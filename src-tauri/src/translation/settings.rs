use std::sync::{Arc, Mutex, MutexGuard};

use uuid::Uuid;

use super::{credentials::Credentials, endpoint};
use crate::{
    contracts::{
        translation::{
            CredentialInput, TranslationConfig, TranslationSettings, TranslationSettingsInput,
        },
        DesktopError, ErrorCode,
    },
    preferences::{translation::StoredTranslation, PreferencesError, PreferencesStore},
};

const MAX_SECRET_BYTES: usize = 4096;
const MAX_RETIRED_CREDENTIALS: usize = 32;

pub(super) struct PreparedRequest {
    pub config: TranslationConfig,
    pub secret: Option<String>,
}

pub(super) struct Settings {
    store: Arc<PreferencesStore>,
    credentials: Credentials,
    operations: Mutex<()>,
}

impl Settings {
    pub fn new(store: Arc<PreferencesStore>, identifier: &str) -> Self {
        Self {
            store,
            credentials: Credentials::new(identifier),
            operations: Mutex::new(()),
        }
    }

    pub fn snapshot(&self) -> Result<TranslationSettings, DesktopError> {
        let _guard = self.lock()?;
        Ok(self.load()?.snapshot())
    }

    pub fn save(
        &self,
        input: TranslationSettingsInput,
        invalidate: impl FnOnce(&str),
    ) -> Result<TranslationSettings, DesktopError> {
        let config = endpoint::normalize(input.config)?;
        let _guard = self.lock()?;
        let mut stored = self.load()?;
        let same_endpoint = stored.config.base_url == config.base_url;
        let credential = match input.credential {
            CredentialInput::Keep if same_endpoint => stored.credential,
            CredentialInput::Keep | CredentialInput::Clear => None,
            CredentialInput::Replace { secret } => {
                validate_secret(&secret)?;
                self.prune(&mut stored);
                if stored.retired_credentials.len() >= MAX_RETIRED_CREDENTIALS {
                    return Err(DesktopError::new(ErrorCode::CredentialUnavailable));
                }
                let account = Uuid::new_v4();
                // 先登记待清理引用。钥匙串写入或偏好提交中断时，旧配置继续有效。
                stored.retired_credentials.push(account);
                self.persist(&stored)?;
                self.credentials.write(account, &config.base_url, secret)?;
                stored.retired_credentials.retain(|entry| *entry != account);
                Some(account)
            }
        };
        if stored.config != config || stored.credential != credential {
            if let Some(old) = stored.credential.filter(|old| Some(*old) != credential) {
                stored.retired_credentials.push(old);
            }
            stored.config = config;
            stored.credential = credential;
            stored.version = Some(Uuid::new_v4());
            self.persist(&stored)?;
        }
        let recorded = stored.snapshot();
        invalidate(&recorded.version);
        if self.prune(&mut stored) && self.persist(&stored).is_err() {
            return Ok(recorded);
        }
        Ok(stored.snapshot())
    }

    pub fn prepare_test(
        &self,
        input: TranslationSettingsInput,
    ) -> Result<PreparedRequest, DesktopError> {
        let config = endpoint::normalize(input.config)?;
        let _guard = self.lock()?;
        let stored = self.load()?;
        let secret = match input.credential {
            CredentialInput::Keep if stored.config.base_url == config.base_url => {
                self.read_secret(stored.credential, &config.base_url)?
            }
            CredentialInput::Replace { secret } => {
                validate_secret(&secret)?;
                Some(secret)
            }
            CredentialInput::Keep | CredentialInput::Clear => None,
        };
        Ok(PreparedRequest { config, secret })
    }

    pub fn prepare_translation(&self, version: &str) -> Result<PreparedRequest, DesktopError> {
        let _guard = self.lock()?;
        let stored = self.load()?;
        if stored
            .version
            .is_none_or(|current| current.to_string() != version)
        {
            return Err(DesktopError::new(ErrorCode::SettingsChanged));
        }
        let config = endpoint::normalize(stored.config)?;
        let secret = self.read_secret(stored.credential, &config.base_url)?;
        Ok(PreparedRequest { config, secret })
    }

    fn read_secret(
        &self,
        credential: Option<Uuid>,
        endpoint: &str,
    ) -> Result<Option<String>, DesktopError> {
        credential
            .map(|account| self.credentials.read(account, endpoint))
            .transpose()
    }

    fn prune(&self, stored: &mut StoredTranslation) -> bool {
        let count = stored.retired_credentials.len();
        stored.retired_credentials.retain(|account| {
            Some(*account) != stored.credential && self.credentials.delete(*account).is_err()
        });
        count != stored.retired_credentials.len()
    }

    fn lock(&self) -> Result<MutexGuard<'_, ()>, DesktopError> {
        self.operations
            .lock()
            .map_err(|_| DesktopError::new(ErrorCode::HostUnavailable))
    }

    fn load(&self) -> Result<StoredTranslation, DesktopError> {
        self.store.translation().map_err(preferences_error)
    }

    fn persist(&self, stored: &StoredTranslation) -> Result<(), DesktopError> {
        self.store
            .set_translation(stored)
            .map_err(preferences_error)
    }
}

fn validate_secret(secret: &str) -> Result<(), DesktopError> {
    if secret.is_empty()
        || secret.len() > MAX_SECRET_BYTES
        || !secret.bytes().all(|byte| byte.is_ascii_graphic())
    {
        return Err(DesktopError::new(ErrorCode::InvalidInput));
    }
    Ok(())
}

fn preferences_error(error: PreferencesError) -> DesktopError {
    DesktopError::new(match error {
        PreferencesError::StorageUnavailable => ErrorCode::StorageUnavailable,
        PreferencesError::Damaged(_) => ErrorCode::PreferencesDamaged,
        PreferencesError::Incompatible => ErrorCode::RecoveryIncompatible,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::contracts::Theme;

    #[test]
    fn translation_and_theme_updates_preserve_each_other() {
        let directory = tempfile::tempdir().expect("temporary preferences");
        let store = Arc::new(PreferencesStore::new(
            directory.path().join("preferences.json"),
        ));
        let settings = Settings::new(Arc::clone(&store), "com.lantern.markdown.unit");
        let input = TranslationSettingsInput {
            config: TranslationConfig {
                base_url: "http://127.0.0.1:12345/v1".into(),
                model: "local-test".into(),
                target_language: "中文".into(),
            },
            credential: CredentialInput::Keep,
        };

        let saved = std::thread::scope(|scope| {
            let theme = scope.spawn(|| store.set_theme(Theme::Dark).expect("save theme"));
            let saved = settings.save(input, |_| {}).expect("save translation");
            theme.join().expect("theme thread");
            saved
        });
        assert_eq!(store.theme().expect("read theme"), Theme::Dark);
        assert_eq!(
            settings.snapshot().expect("read settings").version,
            saved.version
        );
        assert!(settings.prepare_translation("obsolete").is_err());
    }
}
