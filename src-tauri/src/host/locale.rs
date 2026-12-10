use std::sync::Arc;

use tauri::{AppHandle, Emitter, Manager, State, Wry};

use crate::{
    commands::with_preferences,
    contracts::{DesktopError, ErrorCode, Locale},
    localization::{messages, LocaleState},
    preferences::PreferencesStore,
};

pub(super) fn prepare(app: &AppHandle<Wry>, preferences: &PreferencesStore) -> tauri::Result<()> {
    let locale = preferences.locale().unwrap_or_default();
    app.manage(LocaleState::new(locale));
    app.set_menu(super::menu::build(app, locale)?)?;
    Ok(())
}

#[tauri::command]
pub(super) async fn set_locale(
    app: AppHandle,
    state: State<'_, LocaleState>,
    store: State<'_, Arc<PreferencesStore>>,
    locale: Locale,
) -> Result<(), DesktopError> {
    // 串行发布保存结果，让菜单和两个窗口采用相同的偏好版本。
    let _update = state.updates.lock().await;
    with_preferences(Arc::clone(&store), move |store| store.set_locale(locale)).await?;
    state.synchronize(locale);
    if let Err(error) = super::menu::build(&app, locale).and_then(|menu| app.set_menu(menu)) {
        eprintln!("界面语言菜单更新失败: {error}");
    }
    if let Some(settings) = app.get_webview_window(super::settings::LABEL) {
        let _ = settings.set_title(&messages(locale).settings_title);
        super::menu::update_window_actions(&app, settings.is_focused().unwrap_or(false));
    }
    app.emit("locale-changed", locale)
        .map_err(|_| DesktopError::new(ErrorCode::HostUnavailable))
}
