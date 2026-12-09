use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::{save_preferences, PreferencesError, PreferencesStore};
use crate::contracts::translation::{TranslationConfig, TranslationSettings};

const TRANSLATION_KEY: &str = "translation";

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StoredTranslation {
    #[serde(flatten)]
    pub config: TranslationConfig,
    pub version: Option<Uuid>,
    pub credential: Option<Uuid>,
    #[serde(default)]
    pub retired_credentials: Vec<Uuid>,
}

impl Default for StoredTranslation {
    fn default() -> Self {
        Self {
            config: TranslationConfig {
                base_url: String::new(),
                model: String::new(),
                target_language: "简体中文".into(),
            },
            version: None,
            credential: None,
            retired_credentials: Vec::new(),
        }
    }
}

impl StoredTranslation {
    pub(crate) fn snapshot(&self) -> TranslationSettings {
        TranslationSettings {
            config: self.config.clone(),
            version: self
                .version
                .map_or("0".into(), |version| version.to_string()),
            has_credential: self.credential.is_some(),
            credential_cleanup_pending: !self.retired_credentials.is_empty(),
        }
    }
}

impl PreferencesStore {
    pub(crate) fn translation(&self) -> Result<StoredTranslation, PreferencesError> {
        let _guard = self.lock()?;
        let mut current = self.load()?;
        match current.other_fields.remove(TRANSLATION_KEY) {
            Some(value) => {
                serde_json::from_value(value).map_err(|_| PreferencesError::Incompatible)
            }
            None => Ok(StoredTranslation::default()),
        }
    }

    pub(crate) fn set_translation(
        &self,
        translation: &StoredTranslation,
    ) -> Result<(), PreferencesError> {
        let _guard = self.lock()?;
        let mut current = self.load()?;
        let value =
            serde_json::to_value(translation).map_err(|_| PreferencesError::StorageUnavailable)?;
        current.other_fields.insert(TRANSLATION_KEY.into(), value);
        save_preferences(&self.path, &current)?;
        Ok(())
    }
}
