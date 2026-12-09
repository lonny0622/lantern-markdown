use std::{
    fs, io,
    path::{Path, PathBuf},
};

use serde::Deserialize;

use crate::contracts::ErrorCode;

use crate::documents::map_io;

const DRAFT_SCHEMA_VERSION: u32 = 1;

#[derive(Deserialize)]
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
