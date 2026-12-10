mod disk;
pub(crate) mod links;
mod recent;

use std::{
    collections::HashMap,
    fs,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
};

use crate::contracts::{
    workspace::{RecentFile, ReplaceFileInput, Restoration, SaveAsOutcome, SaveAsResult},
    ErrorCode, FileSnapshot, SaveFileInput, SaveFileResult,
};

pub(crate) use disk::{check_size, file_version, map_io};

pub(crate) const MARKDOWN_EXTENSIONS: &[&str] = &["md", "markdown", "mdown", "mkd", "txt"];

#[derive(Default)]
pub(crate) struct OpenRequests(pub(crate) Mutex<Vec<PathBuf>>);

#[derive(Default)]
pub(crate) struct Documents {
    registry: Mutex<FileRegistry>,
    replacements: Mutex<Replacements>,
    recent: Option<recent::RecentFiles>,
}

#[derive(Default)]
struct FileRegistry {
    by_id: HashMap<String, Arc<AuthorizedFile>>,
    by_path: HashMap<PathBuf, String>,
    next_id: u64,
}

struct AuthorizedFile {
    path: PathBuf,
    write_lock: Mutex<()>,
}

#[derive(Default)]
struct Replacements {
    next_token: u64,
    pending: Option<Replacement>,
}

struct Replacement {
    token: u64,
    file_id: String,
    version: String,
    display_path: String,
}

impl FileRegistry {
    fn authorize(&mut self, path: PathBuf) -> String {
        if let Some(id) = self.by_path.get(&path) {
            return id.clone();
        }
        self.next_id += 1;
        let id = self.next_id.to_string();
        self.by_path.insert(path.clone(), id.clone());
        self.by_id.insert(
            id.clone(),
            Arc::new(AuthorizedFile {
                path,
                write_lock: Mutex::new(()),
            }),
        );
        id
    }
}

impl Documents {
    pub(crate) fn with_history(path: PathBuf) -> Self {
        Self {
            recent: Some(recent::RecentFiles::new(path)),
            ..Self::default()
        }
    }

    pub(crate) fn open(&self, selected: &Path) -> Result<FileSnapshot, ErrorCode> {
        let path = fs::canonicalize(selected).map_err(map_io)?;
        self.open_canonical(path)
    }

    fn open_canonical(&self, path: PathBuf) -> Result<FileSnapshot, ErrorCode> {
        let snapshot = snapshot(&path, String::new())?;
        let id = self.authorize_path(path.clone())?;
        self.remember(&path);
        Ok(FileSnapshot {
            file_id: id,
            ..snapshot
        })
    }

    pub(crate) fn recent_files(&self) -> Result<Vec<RecentFile>, ErrorCode> {
        self.recent
            .as_ref()
            .ok_or(ErrorCode::StorageUnavailable)?
            .list()
    }

    pub(crate) fn open_recent_file(&self, id: &str) -> Result<FileSnapshot, ErrorCode> {
        let path = self
            .recent
            .as_ref()
            .ok_or(ErrorCode::StorageUnavailable)?
            .lookup(id)?;
        if !path.is_absolute() || !is_markdown(&path) {
            return Err(ErrorCode::NotAuthorized);
        }
        self.open_canonical(path)
    }

    pub(crate) fn seed_history(&self, restoration: &Restoration) {
        let Some(recent) = &self.recent else { return };
        let candidacy = |tab: &crate::contracts::workspace::RestoredTab| {
            tab.file
                .as_ref()
                .and_then(|file| self.path(&file.file_id).ok())
        };
        let active = restoration
            .tabs
            .iter()
            .find(|tab| Some(tab.tab_id.as_str()) == restoration.active_tab_id.as_deref());
        let paths = active
            .into_iter()
            .filter_map(candidacy)
            .chain(restoration.tabs.iter().rev().filter_map(candidacy));
        if recent.seed(paths).is_err() {
            eprintln!("最近文件记录初始化失败: storageUnavailable");
        }
    }

    fn remember(&self, path: &Path) {
        // 历史记录写入失败不阻止已成功读取或保存的文档。
        if self
            .recent
            .as_ref()
            .is_some_and(|recent| recent.record(path).is_err())
        {
            eprintln!("最近文件记录写入失败: storageUnavailable");
        }
    }

    pub(crate) fn authorize_path(
        &self,
        verified_or_stored_path: PathBuf,
    ) -> Result<String, ErrorCode> {
        if !verified_or_stored_path.is_absolute() {
            return Err(ErrorCode::InvalidInput);
        }
        let mut registry = self
            .registry
            .lock()
            .map_err(|_| ErrorCode::StorageUnavailable)?;
        Ok(registry.authorize(verified_or_stored_path))
    }

    fn authorized(&self, id: &str) -> Result<Arc<AuthorizedFile>, ErrorCode> {
        self.registry
            .lock()
            .map_err(|_| ErrorCode::StorageUnavailable)?
            .by_id
            .get(id)
            .cloned()
            .ok_or(ErrorCode::NotAuthorized)
    }

    pub(crate) fn path(&self, id: &str) -> Result<PathBuf, ErrorCode> {
        Ok(self.authorized(id)?.path.clone())
    }

    pub(crate) fn read(&self, id: &str) -> Result<FileSnapshot, ErrorCode> {
        let file = self.authorized(id)?;
        snapshot(&file.path, id.to_owned())
    }

    pub(crate) fn save(&self, input: SaveFileInput) -> Result<SaveFileResult, ErrorCode> {
        let file = self.authorized(&input.file_id)?;
        let _write = file
            .write_lock
            .lock()
            .map_err(|_| ErrorCode::StorageUnavailable)?;
        let version = disk::save(
            &file.path,
            &input.expected_version,
            input.markdown.as_bytes(),
        )?;
        Ok(SaveFileResult {
            version,
            edit_revision: input.edit_revision,
        })
    }

    pub(crate) fn save_as(
        &self,
        selected: &Path,
        markdown: String,
        edit_revision: u64,
        open_file_ids: &[String],
    ) -> Result<SaveAsOutcome, ErrorCode> {
        let name = selected.file_name().ok_or(ErrorCode::InvalidInput)?;
        let parent = selected.parent().ok_or(ErrorCode::InvalidInput)?;
        let path = fs::canonicalize(parent).map_err(map_io)?.join(name);
        let mut replacements = self
            .replacements
            .lock()
            .map_err(|_| ErrorCode::StorageUnavailable)?;
        replacements.pending = None;
        let id = self.authorize_path(path.clone())?;
        if open_file_ids.contains(&id) {
            return Err(ErrorCode::TargetAlreadyOpen);
        }
        let authorized = self.authorized(&id)?;
        let _write = authorized
            .write_lock
            .lock()
            .map_err(|_| ErrorCode::StorageUnavailable)?;
        match disk::create(&path, markdown.as_bytes())? {
            disk::CreateOutcome::Created => {
                self.remember(&path);
                Ok(SaveAsOutcome::Saved {
                    receipt: SaveAsResult {
                        file: FileSnapshot {
                            file_id: id,
                            display_path: path.to_string_lossy().into_owned(),
                            version: file_version(markdown.as_bytes()),
                            markdown,
                        },
                        edit_revision,
                    },
                })
            }
            disk::CreateOutcome::Exists => {
                if fs::symlink_metadata(&path)
                    .map_err(map_io)?
                    .file_type()
                    .is_symlink()
                {
                    return Err(ErrorCode::FileConflict);
                }
                let canonical = fs::canonicalize(&path).map_err(map_io)?;
                let id = self.authorize_path(canonical.clone())?;
                if open_file_ids.contains(&id) {
                    return Err(ErrorCode::TargetAlreadyOpen);
                }
                let target = snapshot(&canonical, id)?;
                replacements.next_token += 1;
                let token = replacements.next_token;
                replacements.pending = Some(Replacement {
                    token,
                    file_id: target.file_id.clone(),
                    version: target.version.clone(),
                    display_path: target.display_path.clone(),
                });
                Ok(SaveAsOutcome::Replace { token, target })
            }
        }
    }

    pub(crate) fn replace_file(&self, input: ReplaceFileInput) -> Result<SaveAsResult, ErrorCode> {
        let target = self
            .replacements
            .lock()
            .map_err(|_| ErrorCode::StorageUnavailable)?
            .pending
            .take()
            .filter(|target| target.token == input.token)
            .ok_or(ErrorCode::NotAuthorized)?;
        let receipt = self.save(SaveFileInput {
            file_id: target.file_id.clone(),
            expected_version: target.version,
            markdown: input.markdown.clone(),
            edit_revision: input.edit_revision,
        })?;
        if let Ok(path) = self.path(&target.file_id) {
            self.remember(&path);
        }
        Ok(SaveAsResult {
            file: FileSnapshot {
                file_id: target.file_id,
                display_path: target.display_path,
                markdown: input.markdown,
                version: receipt.version,
            },
            edit_revision: receipt.edit_revision,
        })
    }
}

fn snapshot(path: &Path, file_id: String) -> Result<FileSnapshot, ErrorCode> {
    let bytes = disk::read_authorized_path(path)?;
    let version = file_version(&bytes);
    let markdown = String::from_utf8(bytes).map_err(|_| ErrorCode::UnsupportedEncoding)?;
    Ok(FileSnapshot {
        file_id,
        display_path: path.to_string_lossy().into_owned(),
        markdown,
        version,
    })
}

pub(crate) fn is_markdown(path: &Path) -> bool {
    path.extension()
        .and_then(|item| item.to_str())
        .is_some_and(|extension| {
            MARKDOWN_EXTENSIONS
                .iter()
                .any(|item| item.eq_ignore_ascii_case(extension))
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recent_files_keep_order_and_ids_across_restart_and_never_follow_replacement_links() {
        let directory = tempfile::tempdir().unwrap();
        let first = directory.path().join("first.md");
        let second = directory.path().join("second.md");
        let history = directory.path().join("profile").join("recent.json");
        fs::write(&first, "first").unwrap();
        fs::write(&second, "second").unwrap();
        let documents = Documents::with_history(history.clone());
        documents.open(&first).unwrap();
        let stable_id = documents.recent_files().unwrap()[0].id.clone();
        documents.open(&second).unwrap();
        documents.open(&first).unwrap();
        let reopened = Documents::with_history(history);
        let entries = reopened.recent_files().unwrap();
        assert_eq!(entries.len(), 2);
        assert_eq!(entries[0].id, stable_id);
        assert_eq!(
            reopened.open_recent_file(&stable_id).unwrap().markdown,
            "first"
        );
        assert!(matches!(
            reopened.open_recent_file("unknown"),
            Err(ErrorCode::NotFound)
        ));
        fs::remove_file(&first).unwrap();
        assert_eq!(reopened.recent_files().unwrap().len(), 1);
        assert!(matches!(
            reopened.open_recent_file(&stable_id),
            Err(ErrorCode::NotFound)
        ));
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(&second, &first).unwrap();
            assert_eq!(reopened.recent_files().unwrap().len(), 1);
            assert!(matches!(
                reopened.open_recent_file(&stable_id),
                Err(ErrorCode::FileConflict)
            ));
            fs::remove_file(&first).unwrap();
        }
        fs::write(&first, "back").unwrap();
        assert_eq!(reopened.recent_files().unwrap()[0].id, stable_id);
    }

    #[test]
    fn recent_files_recover_from_invalid_json_after_preserving_the_original_bytes() {
        let directory = tempfile::tempdir().unwrap();
        let history = directory.path().join("recent.json");
        let note = directory.path().join("note.md");
        let damaged = b"[invalid";
        fs::write(&history, damaged).unwrap();
        fs::write(&note, "note").unwrap();

        let documents = Documents::with_history(history.clone());
        documents.open(&note).unwrap();
        let reopened = Documents::with_history(history);
        let entries = reopened.recent_files().unwrap();
        assert_eq!(entries.len(), 1);
        assert_eq!(
            reopened.open_recent_file(&entries[0].id).unwrap().markdown,
            "note"
        );
        let backups: Vec<_> = fs::read_dir(directory.path())
            .unwrap()
            .map(Result::unwrap)
            .filter(|entry| {
                entry
                    .file_name()
                    .to_string_lossy()
                    .starts_with("recent-files-damaged-")
            })
            .collect();
        assert_eq!(backups.len(), 1);
        assert_eq!(fs::read(backups[0].path()).unwrap(), damaged);
    }

    #[test]
    fn multiple_authorizations_deduplicate_paths_and_survive_other_opens() {
        let folder = tempfile::tempdir().unwrap();
        let first = folder.path().join("first");
        let second = folder.path().join("second");
        fs::create_dir_all(&first).unwrap();
        fs::create_dir_all(&second).unwrap();
        let first = first.join("notes.md");
        let second = second.join("notes.md");
        fs::write(&first, "one").unwrap();
        fs::write(&second, "two").unwrap();
        let documents = Documents::default();
        let one = documents.open(&first).unwrap();
        let two = documents.open(&second).unwrap();
        assert_ne!(one.file_id, two.file_id);
        assert_eq!(documents.open(&first).unwrap().file_id, one.file_id);
        assert_eq!(documents.read(&one.file_id).unwrap().markdown, "one");
        assert_eq!(documents.read(&two.file_id).unwrap().markdown, "two");
    }

    #[test]
    fn save_retains_unchanged_bytes_and_refuses_external_edits_and_unissued_ids() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("notes.md");
        let original = "\u{feff}# 标题\r\n";
        fs::write(&path, original).unwrap();
        let documents = Documents::default();
        let file = documents.open(&path).unwrap();
        let input = |id: String| SaveFileInput {
            file_id: id,
            markdown: file.markdown.clone(),
            expected_version: file.version.clone(),
            edit_revision: 1,
        };
        assert_eq!(
            documents.save(input(file.file_id.clone())).unwrap().version,
            file.version
        );
        assert_eq!(fs::read(&path).unwrap(), original.as_bytes());
        fs::write(&path, "external").unwrap();
        assert!(matches!(
            documents.save(input(file.file_id)),
            Err(ErrorCode::FileConflict)
        ));
        assert!(matches!(
            documents.save(input("unknown".into())),
            Err(ErrorCode::NotAuthorized)
        ));
    }

    #[cfg(unix)]
    #[test]
    fn a_locked_file_keeps_its_original_bytes() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("locked.md");
        fs::write(&path, "locked").unwrap();
        let documents = Documents::default();
        let file = documents.open(&path).unwrap();
        let lock = fs::OpenOptions::new().write(true).open(&path).unwrap();
        lock.try_lock().unwrap();
        assert!(matches!(
            documents.save(SaveFileInput {
                file_id: file.file_id,
                expected_version: file.version,
                markdown: "change".into(),
                edit_revision: 1,
            }),
            Err(ErrorCode::FileInUse)
        ));
        assert_eq!(fs::read_to_string(&path).unwrap(), "locked");
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn saving_preserves_macos_extended_attributes() {
        use std::process::Command;

        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("tagged.md");
        fs::write(&path, "original").unwrap();
        let attr = "com.lantern.markdown.test";
        let set = Command::new("/usr/bin/xattr")
            .args(["-w", attr, "retained"])
            .arg(&path)
            .status()
            .unwrap();
        assert!(set.success());

        let documents = Documents::default();
        let file = documents.open(&path).unwrap();
        documents
            .save(SaveFileInput {
                file_id: file.file_id,
                expected_version: file.version,
                markdown: "updated".into(),
                edit_revision: 1,
            })
            .unwrap();

        let read = Command::new("/usr/bin/xattr")
            .args(["-p", attr])
            .arg(&path)
            .output()
            .unwrap();
        assert!(read.status.success());
        assert_eq!(
            String::from_utf8(read.stdout).unwrap().trim_end(),
            "retained"
        );
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn save_as_rejects_case_alias_of_an_open_file() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("Notes.md");
        let alias = folder.path().join("notes.md");
        fs::write(&path, "original").unwrap();
        if !alias.exists() {
            // 区分大小写的卷允许这两个名字对应不同的文件。
            return;
        }
        let documents = Documents::default();
        let file = documents.open(&path).unwrap();
        assert!(matches!(
            documents.save_as(&alias, "replacement".into(), 1, &[file.file_id]),
            Err(ErrorCode::TargetAlreadyOpen)
        ));
        assert_eq!(fs::read_to_string(&path).unwrap(), "original");
    }

    #[test]
    fn save_as_confirms_replacement_against_the_checked_version() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("notes.md");
        let documents = Documents::default();
        let SaveAsOutcome::Saved { receipt } =
            documents.save_as(&path, "first".into(), 1, &[]).unwrap()
        else {
            panic!("new file must be saved directly");
        };
        let id = receipt.file.file_id;
        assert!(matches!(
            documents.save_as(&path, "second".into(), 2, std::slice::from_ref(&id)),
            Err(ErrorCode::TargetAlreadyOpen)
        ));
        let SaveAsOutcome::Replace { token, .. } =
            documents.save_as(&path, "second".into(), 2, &[]).unwrap()
        else {
            panic!("existing file requires confirmation");
        };
        fs::write(&path, "third").unwrap();
        assert!(matches!(
            documents.replace_file(ReplaceFileInput {
                token,
                markdown: "second".into(),
                edit_revision: 2
            }),
            Err(ErrorCode::FileConflict)
        ));
        assert_eq!(documents.read(&id).unwrap().markdown, "third");
        let SaveAsOutcome::Replace { token, .. } =
            documents.save_as(&path, "second".into(), 2, &[]).unwrap()
        else {
            panic!("existing file requires a fresh confirmation");
        };
        let replaced = documents
            .replace_file(ReplaceFileInput {
                token,
                markdown: "second".into(),
                edit_revision: 2,
            })
            .unwrap();
        assert_eq!(documents.read(&id).unwrap().markdown, "second");
        assert_eq!(replaced.edit_revision, 2);
    }
}
