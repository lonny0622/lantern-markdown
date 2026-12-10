use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow, WebviewWindowBuilder};
use tokio::sync::Mutex;

use crate::{
    contracts::{DesktopError, ErrorCode},
    localization::{messages, LocaleState},
};

pub(super) const LABEL: &str = "settings";
const PAGE_EVENT: &str = "settings-page-changed";

#[derive(Clone, Copy, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) enum SettingsPage {
    #[default]
    Appearance,
    Translation,
    About,
}

#[derive(Default)]
pub(super) struct SettingsWindow(Mutex<SettingsPage>);

fn unavailable(error: tauri::Error) -> DesktopError {
    eprintln!("设置窗口不可用: {error}");
    DesktopError::new(ErrorCode::HostUnavailable)
}

#[tauri::command]
pub(super) async fn open_settings(app: AppHandle, page: SettingsPage) -> Result<(), DesktopError> {
    // 同一标签只允许一个实例，连续请求保留最后选择的分类。
    let state = app.state::<SettingsWindow>();
    let mut current_page = state.0.lock().await;
    *current_page = page;
    if let Some(window) = app.get_webview_window(LABEL) {
        app.emit_to(LABEL, PAGE_EVENT, page).map_err(unavailable)?;
        if window.is_minimized().map_err(unavailable)? {
            window.unminimize().map_err(unavailable)?;
        }
        if window.is_visible().map_err(unavailable)? {
            window.set_focus().map_err(unavailable)?;
        }
        return Ok(());
    }

    let config = app
        .config()
        .app
        .windows
        .iter()
        .find(|window| window.label == LABEL)
        .ok_or_else(|| DesktopError::new(ErrorCode::HostUnavailable))?;
    WebviewWindowBuilder::from_config(&app, config)
        .and_then(|builder| {
            builder
                .title(&messages(app.state::<LocaleState>().get()).settings_title)
                .build()
        })
        .map_err(unavailable)?;
    Ok(())
}

#[tauri::command]
pub(super) async fn read_settings_page(
    state: State<'_, SettingsWindow>,
) -> Result<SettingsPage, DesktopError> {
    Ok(*state.0.lock().await)
}

#[tauri::command]
pub(super) fn show_settings(window: WebviewWindow) -> Result<(), DesktopError> {
    if window.label() != LABEL {
        return Err(DesktopError::new(ErrorCode::NotAuthorized));
    }
    window.show().map_err(unavailable)?;
    window.set_focus().map_err(unavailable)
}

#[tauri::command]
pub(super) fn close_settings(window: WebviewWindow) -> Result<(), DesktopError> {
    if window.label() != LABEL {
        return Err(DesktopError::new(ErrorCode::NotAuthorized));
    }
    window.close().map_err(unavailable)
}
