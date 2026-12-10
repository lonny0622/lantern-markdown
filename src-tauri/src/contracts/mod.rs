pub(crate) mod translation;
pub(crate) mod workspace;

use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Default, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Theme {
    #[default]
    System,
    Light,
    Dark,
}

#[derive(Clone, Copy, Debug, Default, Deserialize, Eq, PartialEq, Serialize)]
pub(crate) enum Locale {
    #[default]
    #[serde(rename = "zh-CN")]
    SimplifiedChinese,
    #[serde(rename = "en")]
    English,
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
    FileInUse,
    TargetAlreadyOpen,
    WriteUncertain,
    StaleCheckpoint,
    SettingsChanged,
    CredentialUnavailable,
    CredentialReentryRequired,
    ProviderRejected,
    RateLimited,
    Timeout,
    Cancelled,
}

impl DesktopError {
    pub(crate) fn new(code: ErrorCode) -> Self {
        Self {
            code,
            retry_after_ms: None,
        }
    }

    pub(crate) fn rate_limited(retry_after_ms: Option<u64>) -> Self {
        Self {
            code: ErrorCode::RateLimited,
            retry_after_ms,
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
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SaveFileInput {
    pub file_id: String,
    pub expected_version: String,
    pub markdown: String,
    pub edit_revision: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SaveFileResult {
    pub version: String,
    pub edit_revision: u64,
}
