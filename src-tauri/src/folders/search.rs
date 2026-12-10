use std::{
    collections::{BTreeMap, HashSet, VecDeque},
    fs,
    sync::atomic::Ordering,
};

use super::Folders;
use crate::{
    contracts::{
        workspace::{FolderEntry, FolderInput, FolderSearchHit, FolderSearchResult},
        ErrorCode,
    },
    documents::is_markdown,
};

const MAX_VISITED_ENTRIES: usize = 50_000;
const MAX_SEARCH_RESULTS: usize = 100;
const MAX_QUERY_BYTES: usize = 1_024;

impl Folders {
    pub(crate) fn begin_search(&self) -> u64 {
        self.search_generation
            .fetch_add(1, Ordering::Relaxed)
            .wrapping_add(1)
    }

    pub(crate) fn search(
        &self,
        generation: u64,
        folder_ids: Vec<String>,
        query: &str,
    ) -> Result<FolderSearchResult, ErrorCode> {
        if query.len() > MAX_QUERY_BYTES || query.trim().is_empty() {
            return Err(ErrorCode::InvalidInput);
        }
        let query = query.replace('\\', "/").to_lowercase();
        let terms: Vec<_> = query.split_whitespace().collect();
        let mut result = FolderSearchResult::default();
        let mut visited = 0;
        let mut paths_seen = HashSet::new();
        let mut ranked_hits = BTreeMap::new();
        let mut queue = VecDeque::new();

        for folder_id in folder_ids {
            self.path(&folder_id)?;
            queue.push_back(FolderInput {
                folder_id,
                path: Vec::new(),
            });
        }

        'walk: while let Some(input) = queue.pop_front() {
            let directory = match self
                .resolve(&input)
                .and_then(|path| fs::read_dir(path).map_err(crate::documents::map_io))
            {
                Ok(directory) => directory,
                Err(_) => {
                    result.skipped += 1;
                    continue;
                }
            };
            for item in directory {
                if self.search_generation.load(Ordering::Relaxed) != generation {
                    return Err(ErrorCode::Cancelled);
                }
                visited += 1;
                if visited > MAX_VISITED_ENTRIES {
                    result.truncated = true;
                    break 'walk;
                }
                let Ok(item) = item else { continue };
                let Ok(kind) = item.file_type() else { continue };
                let filename = item.file_name();
                let Some(name) = filename.to_str() else {
                    continue;
                };
                if name.starts_with('.') || name.contains(['\\', '\0']) {
                    continue;
                }
                let mut path = input.path.clone();
                path.push(name.to_owned());
                if kind.is_dir() {
                    queue.push_back(FolderInput {
                        folder_id: input.folder_id.clone(),
                        path,
                    });
                    continue;
                }

                let absolute = item.path();
                if !kind.is_file() || !is_markdown(&absolute) {
                    continue;
                }
                let relative = path.join("/").to_lowercase();
                if !terms.iter().all(|term| relative.contains(term))
                    || !paths_seen.insert(absolute.clone())
                {
                    continue;
                }
                let filename = name.to_lowercase();
                let name_matches = terms.iter().all(|term| filename.contains(term));
                let display_path = absolute.to_string_lossy().into_owned();
                ranked_hits.insert(
                    (!name_matches, filename, absolute),
                    FolderSearchHit {
                        folder_id: input.folder_id.clone(),
                        entry: FolderEntry {
                            name: name.to_owned(),
                            display_path,
                            path,
                            directory: false,
                        },
                    },
                );
                // 后扫描到的文件名匹配仍可替换靠后的相对路径匹配。
                if ranked_hits.len() > MAX_SEARCH_RESULTS {
                    ranked_hits.pop_last();
                    result.truncated = true;
                }
            }
        }

        result.hits = ranked_hits.into_values().collect();
        Ok(result)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ranks_filename_matches_ahead_of_path_matches_after_the_result_limit() {
        let temp = tempfile::tempdir().unwrap();
        let earlier = temp.path().join("earlier");
        let nested = earlier.join("roadmap");
        let later = temp.path().join("later");
        fs::create_dir_all(&nested).unwrap();
        fs::create_dir(&later).unwrap();
        for index in 0..=MAX_SEARCH_RESULTS {
            fs::write(nested.join(format!("notes-{index:03}.md")), "").unwrap();
        }
        // 让更好的匹配处于比第一批相对路径命中更深的层级。
        let deferred = later.join("planning").join("drafts");
        fs::create_dir_all(&deferred).unwrap();
        fs::write(deferred.join("roadmap.md"), "").unwrap();

        let folders = Folders::default();
        let first = folders.open(&earlier).unwrap();
        let second = folders.open(&later).unwrap();
        let result = folders
            .search(
                folders.begin_search(),
                vec![first.folder_id, second.folder_id],
                "roadmap",
            )
            .unwrap();

        assert!(result.truncated);
        assert_eq!(result.hits.len(), MAX_SEARCH_RESULTS);
        assert_eq!(result.hits[0].entry.name, "roadmap.md");
    }

    #[test]
    fn searches_nested_paths_once_without_hidden_entries_or_links() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path().join("notes");
        let nested = root.join("Planning");
        fs::create_dir_all(&nested).unwrap();
        fs::write(nested.join("季度 ROADMAP.md"), "sample").unwrap();
        fs::write(nested.join("ROADMAP.pdf"), "ignored").unwrap();
        fs::write(nested.join(".roadmap.md"), "hidden").unwrap();
        #[cfg(unix)]
        std::os::unix::fs::symlink(
            nested.join("季度 ROADMAP.md"),
            nested.join("linked-roadmap.md"),
        )
        .unwrap();

        let folders = Folders::default();
        let parent = folders.open(&root).unwrap();
        let child = folders.open(&nested).unwrap();
        let generation = folders.begin_search();
        let result = folders
            .search(
                generation,
                vec![parent.folder_id.clone(), child.folder_id],
                "roadmap",
            )
            .unwrap();
        assert_eq!(result.hits.len(), 1);
        assert_eq!(result.hits[0].entry.name, "季度 ROADMAP.md");
        assert!(!result.truncated);
        let result = folders
            .search(generation, vec![parent.folder_id.clone()], "planning 季度")
            .unwrap();
        assert_eq!(result.hits.len(), 1);
        assert!(matches!(
            folders.search(generation, vec!["missing".into()], "roadmap"),
            Err(ErrorCode::NotAuthorized)
        ));

        folders.begin_search();
        assert!(matches!(
            folders.search(generation, vec![parent.folder_id], "roadmap"),
            Err(ErrorCode::Cancelled)
        ));
    }
}
