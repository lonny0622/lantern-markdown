use std::{
    fs,
    io::{self, Write},
    path::{Path, PathBuf},
    sync::Mutex,
};

use serde::{Deserialize, Serialize};
use tempfile::{Builder, NamedTempFile};

use super::disk::{sync_parent, verify_canonical_path};
use crate::contracts::{workspace::RecentFile, ErrorCode};

const MAX_RECENT_FILES: usize = 20;

#[derive(Serialize, Deserialize)]
struct Entry {
    id: String,
    #[serde(with = "stored_path")]
    path: PathBuf,
}

pub(super) struct RecentFiles {
    path: PathBuf,
    lock: Mutex<()>,
}

impl RecentFiles {
    pub(super) fn new(path: PathBuf) -> Self {
        Self {
            path,
            lock: Mutex::new(()),
        }
    }

    pub(super) fn list(&self) -> Result<Vec<RecentFile>, ErrorCode> {
        let entries = {
            let _guard = self
                .lock
                .lock()
                .map_err(|_| ErrorCode::StorageUnavailable)?;
            self.load()?
        };
        Ok(entries
            .into_iter()
            .filter(|entry| {
                // 保留原记录，以便移动卷重新挂载后再次显示。
                !matches!(
                    verify_canonical_path(&entry.path),
                    Err(ErrorCode::NotFound | ErrorCode::FileConflict)
                )
            })
            .map(|entry| {
                let display_path = entry.path.to_string_lossy().into_owned();
                RecentFile {
                    id: entry.id,
                    name: entry
                        .path
                        .file_name()
                        .map(|name| name.to_string_lossy().into_owned())
                        .unwrap_or_else(|| display_path.clone()),
                    display_path,
                }
            })
            .collect())
    }

    pub(super) fn lookup(&self, id: &str) -> Result<PathBuf, ErrorCode> {
        let _guard = self
            .lock
            .lock()
            .map_err(|_| ErrorCode::StorageUnavailable)?;
        self.load()?
            .into_iter()
            .find(|entry| entry.id == id)
            .map(|entry| entry.path)
            .ok_or(ErrorCode::NotFound)
    }

    pub(super) fn record(&self, path: &Path) -> Result<(), ErrorCode> {
        let _guard = self
            .lock
            .lock()
            .map_err(|_| ErrorCode::StorageUnavailable)?;
        let mut entries = self.load()?;
        if entries.first().is_some_and(|entry| entry.path == path) {
            return Ok(());
        }
        let id = entries
            .iter()
            .position(|entry| entry.path == path)
            .map(|index| entries.remove(index).id)
            .unwrap_or_else(new_id);
        entries.insert(
            0,
            Entry {
                id,
                path: path.to_owned(),
            },
        );
        entries.truncate(MAX_RECENT_FILES);
        self.persist(&entries)
    }

    pub(super) fn seed(&self, paths: impl IntoIterator<Item = PathBuf>) -> Result<(), ErrorCode> {
        let _guard = self
            .lock
            .lock()
            .map_err(|_| ErrorCode::StorageUnavailable)?;
        if !self.load()?.is_empty() {
            return Ok(());
        }
        let mut seen = std::collections::HashSet::new();
        let entries: Vec<_> = paths
            .into_iter()
            .filter(|path| seen.insert(path.clone()))
            .take(MAX_RECENT_FILES)
            .map(|path| Entry { id: new_id(), path })
            .collect();
        if entries.is_empty() {
            Ok(())
        } else {
            self.persist(&entries)
        }
    }

    fn persist(&self, entries: &[Entry]) -> Result<(), ErrorCode> {
        let parent = self.path.parent().ok_or(ErrorCode::StorageUnavailable)?;
        fs::create_dir_all(parent).map_err(super::map_io)?;
        let mut pending = NamedTempFile::new_in(parent).map_err(super::map_io)?;
        serde_json::to_writer(pending.as_file_mut(), entries)
            .map_err(|_| ErrorCode::StorageUnavailable)?;
        pending.flush().map_err(super::map_io)?;
        pending.as_file().sync_all().map_err(super::map_io)?;
        pending
            .persist(&self.path)
            .map_err(|error| super::map_io(error.error))?;
        sync_parent(parent)
    }

    fn load(&self) -> Result<Vec<Entry>, ErrorCode> {
        let raw = match fs::read(&self.path) {
            Ok(raw) => raw,
            Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
            Err(error) => return Err(super::map_io(error)),
        };
        match serde_json::from_slice(&raw) {
            Ok(entries) => Ok(entries),
            Err(_) => {
                self.back_up(&raw)?;
                self.persist(&[])?;
                Ok(Vec::new())
            }
        }
    }

    fn back_up(&self, raw: &[u8]) -> Result<(), ErrorCode> {
        let parent = self.path.parent().ok_or(ErrorCode::StorageUnavailable)?;
        let mut backup = Builder::new()
            .prefix("recent-files-damaged-")
            .suffix(".json")
            .tempfile_in(parent)
            .map_err(super::map_io)?;
        backup.write_all(raw).map_err(super::map_io)?;
        backup.as_file().sync_all().map_err(super::map_io)?;
        backup.keep().map_err(|error| super::map_io(error.error))?;
        sync_parent(parent)
    }
}

fn new_id() -> String {
    uuid::Uuid::new_v4().to_string()
}

mod stored_path {
    use std::path::{Path, PathBuf};

    use serde::{Deserialize, Deserializer, Serialize, Serializer};

    // 保留已发布的字符串格式，只有系统路径无法转成 UTF-8 时才使用原生编码。
    #[derive(Deserialize, Serialize)]
    #[serde(untagged)]
    enum StoredPath {
        Text(String),
        #[cfg(unix)]
        Unix {
            unix_bytes: Vec<u8>,
        },
        #[cfg(windows)]
        Windows {
            windows_wide: Vec<u16>,
        },
    }

    pub(super) fn serialize<S: Serializer>(path: &Path, serializer: S) -> Result<S::Ok, S::Error> {
        if let Some(text) = path.to_str() {
            return serializer.serialize_str(text);
        }
        #[cfg(unix)]
        {
            use std::os::unix::ffi::OsStrExt;
            StoredPath::Unix {
                unix_bytes: path.as_os_str().as_bytes().to_vec(),
            }
            .serialize(serializer)
        }
        #[cfg(windows)]
        {
            use std::os::windows::ffi::OsStrExt;
            StoredPath::Windows {
                windows_wide: path.as_os_str().encode_wide().collect(),
            }
            .serialize(serializer)
        }
    }

    pub(super) fn deserialize<'de, D: Deserializer<'de>>(
        deserializer: D,
    ) -> Result<PathBuf, D::Error> {
        Ok(match StoredPath::deserialize(deserializer)? {
            StoredPath::Text(path) => PathBuf::from(path),
            #[cfg(unix)]
            StoredPath::Unix { unix_bytes } => {
                use std::os::unix::ffi::OsStringExt;
                PathBuf::from(std::ffi::OsString::from_vec(unix_bytes))
            }
            #[cfg(windows)]
            StoredPath::Windows { windows_wide } => {
                use std::os::windows::ffi::OsStringExt;
                PathBuf::from(std::ffi::OsString::from_wide(&windows_wide))
            }
        })
    }
}

#[cfg(all(test, unix))]
mod tests {
    use std::{ffi::OsStr, os::unix::ffi::OsStrExt};

    use super::*;

    #[test]
    fn seed_retains_both_non_utf8_and_utf8_paths() {
        let directory = tempfile::tempdir().unwrap();
        let raw_name = OsStr::from_bytes(b"raw-\xff.md");
        let non_utf8 = directory.path().join(raw_name);
        let utf8 = directory.path().join("normal.md");
        let history = directory.path().join("recent.json");

        // 测试历史存储本身，因为运行测试的卷可能拒绝创建这样的文件名。
        RecentFiles::new(history.clone())
            .seed([non_utf8.clone(), utf8.clone()])
            .unwrap();
        let reopened = RecentFiles::new(history);
        let entries = reopened.load().unwrap();
        assert_eq!(entries.len(), 2);
        assert_eq!(reopened.lookup(&entries[0].id).unwrap(), non_utf8);
        assert_eq!(reopened.lookup(&entries[1].id).unwrap(), utf8);
    }
}
