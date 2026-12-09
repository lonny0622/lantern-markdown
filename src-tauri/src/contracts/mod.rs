use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Default, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Theme {
    #[default]
    System,
    Light,
    Dark,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DesktopError {
    code: ErrorCode,
    retry_after_ms: Option<u64>,
}

#[derive(Clone, Copy, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum ErrorCode {
    StorageUnavailable,
    PreferencesDamaged,
    RecoveryIncompatible,
    HostUnavailable,
    InvalidInput,
    NotFound,
    NotAuthorized,
    UnsupportedEncoding,
    FileConflict,
    DraftInUse,
}

impl DesktopError {
    pub(crate) fn new(code: ErrorCode) -> Self {
        Self {
            code,
            retry_after_ms: None,
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct FileSnapshot {
    pub file_id: String,
    pub display_path: String,
    pub markdown: String,
    pub version: String,
    pub recovery_conflict: bool,
    pub recovery_unverified: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SaveFileInput {
    pub file_id: String,
    pub expected_version: String,
    pub markdown: String,
    pub edit_revision: u64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DiscardDraftInput {
    pub file_id: String,
    pub expected_version: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SaveFileResult {
    pub version: String,
    pub edit_revision: u64,
}
