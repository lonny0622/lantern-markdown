pub(crate) mod translation;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::{
    fs,
    io::{self, Write},
    path::{Path, PathBuf},
    sync::{Mutex, MutexGuard},
};
use tempfile::{Builder, NamedTempFile};

use crate::contracts::{Locale, Theme};

const SCHEMA_VERSION: u32 = 1;

#[derive(Debug)]
pub(crate) enum PreferencesError {
    StorageUnavailable,
    Damaged(Vec<u8>),
    Incompatible,
}

impl From<io::Error> for PreferencesError {
    fn from(_: io::Error) -> Self {
        Self::StorageUnavailable
    }
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Preferences {
    schema_version: u32,
    #[serde(default)]
    theme: Theme,
    #[serde(default)]
    locale: Locale,
    // 偏好写入要保留由同一服务维护的其他字段。
    #[serde(flatten)]
    other_fields: Map<String, Value>,
}

impl Default for Preferences {
    fn default() -> Self {
        Self {
            schema_version: SCHEMA_VERSION,
            theme: Theme::System,
            locale: Locale::default(),
            other_fields: Map::new(),
        }
    }
}

pub(crate) struct PreferencesStore {
    path: PathBuf,
    update_lock: Mutex<()>,
}

impl PreferencesStore {
    pub(crate) fn new(path: PathBuf) -> Self {
        Self {
            path,
            update_lock: Mutex::new(()),
        }
    }

    pub(crate) fn theme(&self) -> Result<Theme, PreferencesError> {
        let _guard = self.lock()?;
        Ok(self.load()?.theme)
    }

    pub(crate) fn set_theme(&self, theme: Theme) -> Result<(), PreferencesError> {
        self.update(|preferences| {
            let changed = preferences.theme != theme;
            preferences.theme = theme;
            changed
        })
    }

    pub(crate) fn locale(&self) -> Result<Locale, PreferencesError> {
        let _guard = self.lock()?;
        Ok(self.load()?.locale)
    }

    pub(crate) fn set_locale(&self, locale: Locale) -> Result<(), PreferencesError> {
        self.update(|preferences| {
            let changed = preferences.locale != locale;
            preferences.locale = locale;
            changed
        })
    }

    fn update(
        &self,
        change: impl FnOnce(&mut Preferences) -> bool,
    ) -> Result<(), PreferencesError> {
        let _guard = self.lock()?;
        let (mut preferences, recovered) = match self.load() {
            Ok(preferences) => (preferences, false),
            Err(PreferencesError::Damaged(bytes)) => {
                backup_damaged_preferences(&self.path, &bytes)?;
                (Preferences::default(), true)
            }
            Err(error) => return Err(error),
        };
        if change(&mut preferences) || recovered {
            save_preferences(&self.path, &preferences)?;
        }
        Ok(())
    }

    fn lock(&self) -> io::Result<MutexGuard<'_, ()>> {
        self.update_lock
            .lock()
            .map_err(|_| io::Error::other("preferences lock poisoned"))
    }

    fn load(&self) -> Result<Preferences, PreferencesError> {
        let bytes = match fs::read(&self.path) {
            Ok(bytes) => bytes,
            Err(error) if error.kind() == io::ErrorKind::NotFound => {
                return Ok(Preferences::default());
            }
            Err(error) => return Err(error.into()),
        };
        let Ok(json) = serde_json::from_slice::<Value>(&bytes) else {
            return Err(PreferencesError::Damaged(bytes));
        };
        match json.get("schemaVersion").and_then(Value::as_u64) {
            Some(version) if version != u64::from(SCHEMA_VERSION) => {
                Err(PreferencesError::Incompatible)
            }
            Some(_) => serde_json::from_value(json).map_err(|_| PreferencesError::Damaged(bytes)),
            None => Err(PreferencesError::Damaged(bytes)),
        }
    }
}

fn backup_damaged_preferences(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let directory = path
        .parent()
        .ok_or_else(|| io::Error::other("preferences path has no parent"))?;
    // 留好可恢复的原始字节后，才允许替换损坏的偏好文件。
    let mut backup = Builder::new()
        .prefix("preferences-damaged-")
        .suffix(".json")
        .tempfile_in(directory)?;
    backup.write_all(bytes)?;
    backup.as_file().sync_all()?;
    backup.keep().map_err(|error| error.error)?;
    Ok(())
}

fn save_preferences(path: &Path, preferences: &Preferences) -> io::Result<()> {
    let directory = path
        .parent()
        .ok_or_else(|| io::Error::other("preferences path has no parent"))?;
    fs::create_dir_all(directory)?;

    // 在同一目录完成临时文件写入，完整写入后再替换偏好文件。
    let mut pending = NamedTempFile::new_in(directory)?;
    serde_json::to_writer_pretty(pending.as_file_mut(), preferences)?;
    pending.write_all(b"\n")?;
    pending.as_file().sync_all()?;
    pending.persist(path).map_err(|error| error.error)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn defaults_to_system_and_restores_saved_theme() -> Result<(), PreferencesError> {
        let directory = tempfile::tempdir()?;
        let path = directory.path().join("config/preferences.json");
        let store = PreferencesStore::new(path.clone());

        assert_eq!(store.theme()?, Theme::System);
        store.set_theme(Theme::Dark)?;
        assert_eq!(PreferencesStore::new(path).theme()?, Theme::Dark);
        Ok(())
    }

    #[test]
    fn saves_locale_and_keeps_theme_and_translation_settings() -> Result<(), PreferencesError> {
        let directory = tempfile::tempdir()?;
        let path = directory.path().join("preferences.json");
        fs::write(
            &path,
            r#"{"schemaVersion":1,"theme":"dark","translation":{"model":"sample"}}"#,
        )?;
        let store = PreferencesStore::new(path.clone());
        assert_eq!(store.locale()?, Locale::SimplifiedChinese);
        store.set_locale(Locale::English)?;

        let reopened = PreferencesStore::new(path.clone());
        assert_eq!(reopened.locale()?, Locale::English);
        assert_eq!(reopened.theme()?, Theme::Dark);
        reopened.set_theme(Theme::Light)?;
        let saved: Value = serde_json::from_slice(&fs::read(path)?).expect("保存结果应为有效 JSON");
        assert_eq!(saved["locale"], "en");
        assert_eq!(saved["translation"]["model"], "sample");
        Ok(())
    }

    #[test]
    fn updating_theme_keeps_unrelated_preferences() -> Result<(), PreferencesError> {
        let directory = tempfile::tempdir()?;
        let path = directory.path().join("preferences.json");
        fs::write(
            &path,
            r#"{"schemaVersion":1,"translation":{"model":"sample"}}"#,
        )?;

        PreferencesStore::new(path.clone()).set_theme(Theme::Light)?;
        let saved: Value = serde_json::from_slice(&fs::read(path)?).expect("保存结果应为有效 JSON");
        assert_eq!(saved["theme"], "light");
        assert_eq!(saved["translation"]["model"], "sample");
        Ok(())
    }

    #[test]
    fn leaves_a_future_schema_intact() -> Result<(), PreferencesError> {
        let directory = tempfile::tempdir()?;
        let path = directory.path().join("preferences.json");
        let original = r#"{"schemaVersion":2,"theme":"future-theme"}"#;
        fs::write(&path, original)?;

        assert!(matches!(
            PreferencesStore::new(path.clone()).set_theme(Theme::Dark),
            Err(PreferencesError::Incompatible)
        ));
        assert_eq!(fs::read_to_string(path)?, original);
        assert_eq!(fs::read_dir(directory.path())?.count(), 1);
        Ok(())
    }

    #[test]
    fn recovers_damaged_preferences_after_preserving_original_bytes() -> Result<(), PreferencesError>
    {
        let directory = tempfile::tempdir()?;
        let path = directory.path().join("preferences.json");
        let original = b"{\"schemaVersion\":1,\"theme\":";
        fs::write(&path, original)?;
        let store = PreferencesStore::new(path.clone());
        assert!(matches!(store.theme(), Err(PreferencesError::Damaged(_))));
        assert_eq!(fs::read(&path)?, original);

        store.set_theme(Theme::System)?;
        assert_eq!(store.theme()?, Theme::System);
        let backups: Vec<_> = fs::read_dir(directory.path())?
            .filter_map(Result::ok)
            .filter(|entry| {
                entry
                    .file_name()
                    .to_string_lossy()
                    .starts_with("preferences-damaged-")
            })
            .collect();
        assert_eq!(backups.len(), 1);
        assert_eq!(fs::read(backups[0].path())?, original);
        Ok(())
    }
}
