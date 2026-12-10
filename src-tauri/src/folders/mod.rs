mod search;

use std::{
    collections::HashMap,
    fs,
    path::{Component, Path, PathBuf},
    sync::{atomic::AtomicU64, Mutex},
};

use crate::{
    contracts::{
        workspace::{FolderEntry, FolderInput, FolderRoot},
        ErrorCode,
    },
    documents::{is_markdown, map_io},
};

#[derive(Default)]
pub(crate) struct Folders {
    state: Mutex<FolderState>,
    search_generation: AtomicU64,
}

#[derive(Default)]
struct FolderState {
    next_id: u64,
    roots: HashMap<String, PathBuf>,
}

impl Folders {
    pub(crate) fn open(&self, path: &Path) -> Result<FolderRoot, ErrorCode> {
        let canonical = fs::canonicalize(path).map_err(map_io)?;
        if !canonical.is_dir() {
            return Err(ErrorCode::InvalidInput);
        }
        self.restore(canonical)
    }

    pub(crate) fn restore(&self, path: PathBuf) -> Result<FolderRoot, ErrorCode> {
        if !path.is_absolute() {
            return Err(ErrorCode::InvalidInput);
        }
        let mut state = self
            .state
            .lock()
            .map_err(|_| ErrorCode::StorageUnavailable)?;
        if let Some((id, _)) = state.roots.iter().find(|(_, current)| *current == &path) {
            return Ok(root_info(id.clone(), &path));
        }
        state.next_id += 1;
        let id = state.next_id.to_string();
        let info = root_info(id.clone(), &path);
        state.roots.insert(id, path);
        Ok(info)
    }

    pub(crate) fn path(&self, id: &str) -> Result<PathBuf, ErrorCode> {
        self.state
            .lock()
            .map_err(|_| ErrorCode::StorageUnavailable)?
            .roots
            .get(id)
            .cloned()
            .ok_or(ErrorCode::NotAuthorized)
    }

    fn resolve(&self, input: &FolderInput) -> Result<PathBuf, ErrorCode> {
        let root = self.path(&input.folder_id)?;
        let target = join_relative(&root, &input.path)?;
        let canonical = fs::canonicalize(&target).map_err(map_io)?;
        // 不显示链接节点，解析时也拒绝链接、目录联接和失效根目录。
        if canonical != target || !canonical.starts_with(&root) {
            return Err(ErrorCode::NotAuthorized);
        }
        Ok(canonical)
    }

    pub(crate) fn selected_file(&self, input: &FolderInput) -> Result<PathBuf, ErrorCode> {
        let path = self.resolve(input)?;
        if !is_markdown(&path) || !path.is_file() {
            return Err(ErrorCode::InvalidInput);
        }
        Ok(path)
    }

    pub(crate) fn list(&self, input: FolderInput) -> Result<Vec<FolderEntry>, ErrorCode> {
        let root = self.resolve(&input)?;
        let mut entries = Vec::new();
        for item in fs::read_dir(root).map_err(map_io)? {
            let Ok(item) = item else { continue };
            let Ok(kind) = item.file_type() else { continue };
            let filename = item.file_name();
            let Some(name) = filename.to_str() else {
                continue;
            };
            if name.starts_with('.')
                || !(kind.is_dir() || (kind.is_file() && is_markdown(&item.path())))
            {
                continue;
            }
            let mut path = input.path.clone();
            path.push(name.into());
            entries.push(FolderEntry {
                name: name.into(),
                display_path: item.path().to_string_lossy().into_owned(),
                path,
                directory: kind.is_dir(),
            });
        }
        entries.sort_by_cached_key(|entry| {
            (
                !entry.directory,
                entry.name.to_lowercase(),
                entry.name.clone(),
            )
        });
        Ok(entries)
    }
}

fn root_info(folder_id: String, path: &Path) -> FolderRoot {
    let display_path = path.to_string_lossy().into_owned();
    let name = path
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_else(|| display_path.clone());
    FolderRoot {
        folder_id,
        name,
        display_path,
    }
}

pub(crate) fn join_relative(root: &Path, parts: &[String]) -> Result<PathBuf, ErrorCode> {
    let mut path = root.to_path_buf();
    for part in parts {
        let mut components = Path::new(part).components();
        if part.contains(['/', '\\', '\0'])
            || !matches!((components.next(), components.next()), (Some(Component::Normal(name)), None) if name == part.as_str())
        {
            return Err(ErrorCode::InvalidInput);
        }
        path.push(part);
    }
    Ok(path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_paths_outside_the_root_and_never_lists_symlinks() {
        let directory = tempfile::tempdir().unwrap();
        let root_path = directory.path().join("root");
        fs::create_dir(&root_path).unwrap();
        fs::write(root_path.join("notes.MD"), "inside").unwrap();
        fs::write(directory.path().join("outside.md"), "outside").unwrap();
        let folders = Folders::default();
        let root = folders.open(&root_path).unwrap();
        let input = |path: Vec<String>| FolderInput {
            folder_id: root.folder_id.clone(),
            path,
        };
        assert!(matches!(
            folders.selected_file(&input(vec!["..".into(), "outside.md".into()])),
            Err(ErrorCode::InvalidInput)
        ));
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(
                directory.path().join("outside.md"),
                root_path.join("linked.md"),
            )
            .unwrap();
            assert!(matches!(
                folders.selected_file(&input(vec!["linked.md".into()])),
                Err(ErrorCode::NotAuthorized)
            ));
        }
        assert_eq!(folders.list(input(vec![])).unwrap().len(), 1);
    }
}
