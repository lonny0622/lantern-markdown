use std::{
    fs,
    io::{self, Write},
    path::{Path, PathBuf},
};

use serde::{Deserialize, Serialize};
use tempfile::NamedTempFile;

use crate::contracts::ErrorCode;

use super::map_io;

const DRAFT_SCHEMA_VERSION: u32 = 1;

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Draft {
    schema_version: u32,
    pub(super) path: PathBuf,
    pub(super) version: String,
    pub(super) markdown: String,
    // 早期样机的草稿未记录是否通过了原文检查。
    #[serde(default)]
    pub(super) verified: bool,
}

impl Draft {
    pub(super) fn new(path: PathBuf, version: String, markdown: String) -> Self {
        Self {
            schema_version: DRAFT_SCHEMA_VERSION,
            path,
            version,
            markdown,
            verified: true,
        }
    }
}

pub(super) fn read(path: &Path) -> Result<Option<Draft>, ErrorCode> {
    let bytes = match fs::read(path) {
        Ok(bytes) => bytes,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(map_io(error)),
    };
    let draft: Draft =
        serde_json::from_slice(&bytes).map_err(|_| ErrorCode::RecoveryIncompatible)?;
    if draft.schema_version != DRAFT_SCHEMA_VERSION {
        return Err(ErrorCode::RecoveryIncompatible);
    }
    Ok(Some(draft))
}

pub(super) fn write(path: &Path, draft: &Draft) -> Result<(), ErrorCode> {
    // 不可识别的草稿保留原始字节，供兼容版本或手动恢复。
    if let Some(previous) = read(path)? {
        if previous.path != draft.path || previous.version != draft.version {
            return Err(ErrorCode::DraftInUse);
        }
    }
    let parent = path.parent().ok_or(ErrorCode::InvalidInput)?;
    fs::create_dir_all(parent).map_err(map_io)?;
    let mut pending = NamedTempFile::new_in(parent).map_err(map_io)?;
    serde_json::to_writer(pending.as_file_mut(), draft)
        .map_err(|_| ErrorCode::StorageUnavailable)?;
    pending.write_all(b"\n").map_err(map_io)?;
    pending.as_file().sync_all().map_err(map_io)?;
    pending.persist(path).map_err(|error| map_io(error.error))?;
    Ok(())
}

pub(super) fn remove_saved(
    path: &Path,
    source_path: &Path,
    previous_version: &str,
) -> Result<(), ErrorCode> {
    let existing = match read(path) {
        Err(ErrorCode::RecoveryIncompatible) => return Ok(()),
        result => result?,
    };
    if let Some(draft) = existing {
        if draft.path == source_path && draft.version == previous_version {
            fs::remove_file(path).map_err(map_io)?;
        }
    }
    Ok(())
}
