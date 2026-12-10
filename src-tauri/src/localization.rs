use std::sync::{Mutex, OnceLock};

use serde::Deserialize;

use crate::contracts::Locale;

#[derive(Default)]
pub(crate) struct LocaleState {
    current: Mutex<Locale>,
    pub(crate) updates: tokio::sync::Mutex<()>,
}

impl LocaleState {
    pub(crate) fn new(locale: Locale) -> Self {
        Self {
            current: Mutex::new(locale),
            ..Self::default()
        }
    }

    pub(crate) fn get(&self) -> Locale {
        self.current
            .lock()
            .map(|locale| *locale)
            .unwrap_or_default()
    }

    pub(crate) fn synchronize(&self, locale: Locale) {
        if let Ok(mut current) = self.current.lock() {
            *current = locale;
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct NativeMessages {
    pub document_menu: String,
    pub edit_menu: String,
    pub window_menu: String,
    pub new_document: String,
    pub open_file: String,
    pub open_folder: String,
    pub save: String,
    pub save_as: String,
    pub toggle_mode: String,
    pub close_tab: String,
    pub close_settings: String,
    pub settings: String,
    pub settings_title: String,
    pub undo: String,
    pub redo: String,
    pub cut: String,
    pub copy: String,
    pub paste: String,
    pub select_all: String,
    pub minimize: String,
    pub maximize: String,
    pub close_window: String,
    pub quit: String,
    #[cfg(target_os = "macos")]
    pub about: String,
    #[cfg(target_os = "macos")]
    pub services: String,
    #[cfg(target_os = "macos")]
    pub hide: String,
    #[cfg(target_os = "macos")]
    pub hide_others: String,
    pub pick_documents: String,
    pub pick_document_types: String,
    pub pick_folder: String,
    pub pick_save_as: String,
}

#[derive(Deserialize)]
struct Catalog {
    native: NativeMessages,
}

pub(crate) fn messages(locale: Locale) -> &'static NativeMessages {
    static CHINESE: OnceLock<Catalog> = OnceLock::new();
    static ENGLISH: OnceLock<Catalog> = OnceLock::new();
    let (catalog, source) = match locale {
        Locale::SimplifiedChinese => (&CHINESE, include_str!("../../src/i18n/locales/zh-CN.json")),
        Locale::English => (&ENGLISH, include_str!("../../src/i18n/locales/en.json")),
    };
    &catalog
        .get_or_init(|| serde_json::from_str(source).expect("随构建打包的原生界面词条应完整"))
        .native
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn both_bundled_languages_have_native_labels() {
        assert_eq!(messages(Locale::SimplifiedChinese).document_menu, "文档");
        assert_eq!(messages(Locale::English).document_menu, "Document");
    }
}
