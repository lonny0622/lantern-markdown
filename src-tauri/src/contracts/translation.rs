use serde::{Deserialize, Serialize};

#[derive(Clone, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct TranslationConfig {
    pub base_url: String,
    pub model: String,
    pub target_language: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct TranslationSettingsInput {
    #[serde(flatten)]
    pub config: TranslationConfig,
    pub credential: CredentialInput,
}

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "camelCase")]
pub(crate) enum CredentialInput {
    Keep,
    Replace { secret: String },
    Clear,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct TranslationSettings {
    #[serde(flatten)]
    pub config: TranslationConfig,
    pub version: String,
    pub has_credential: bool,
    pub credential_cleanup_pending: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct TranslationRequest {
    pub request_id: String,
    pub settings_version: String,
    pub text: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct TranslationResult {
    pub request_id: String,
    pub translation: String,
}

#[derive(Serialize)]
pub(crate) struct TranslationSample {
    pub sample: String,
}
