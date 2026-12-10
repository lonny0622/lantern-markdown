use std::{
    path::PathBuf,
    sync::atomic::{AtomicBool, Ordering},
};

use tauri::{AppHandle, Emitter, Manager, RunEvent, State, Window, WindowEvent, Wry};

use crate::{
    contracts::{DesktopError, ErrorCode},
    documents::{is_markdown, OpenRequests},
};

#[derive(Default)]
pub(super) struct CloseState {
    armed: AtomicBool,
    allowed: AtomicBool,
}

pub(super) fn setup(app: &AppHandle<Wry>) {
    let initial = std::env::args_os()
        .skip(1)
        .map(PathBuf::from)
        .filter(|path| path.is_file() && is_markdown(path))
        .collect();
    app.manage(OpenRequests(std::sync::Mutex::new(initial)));
    app.manage(CloseState::default());
}

fn request_close(app: &AppHandle<Wry>) -> bool {
    let close = app.state::<CloseState>();
    if !close.armed.load(Ordering::Acquire) || close.allowed.load(Ordering::Acquire) {
        return false;
    }
    app.emit_to("main", "workspace-close-requested", ()).is_ok()
}

pub(super) fn window_event(window: &Window<Wry>, event: &WindowEvent) {
    let app = window.app_handle();
    let is_settings = window.label() == super::settings::LABEL;
    match event {
        WindowEvent::Focused(true) => super::menu::update_window_actions(app, is_settings),
        WindowEvent::CloseRequested { api, .. }
            if window.label() == "main" && request_close(app) =>
        {
            api.prevent_close();
        }
        WindowEvent::Destroyed if is_settings => super::menu::update_window_actions(app, false),
        WindowEvent::Destroyed if window.label() == "main" => {
            if let Some(settings) = app.get_webview_window(super::settings::LABEL) {
                let _ = settings.close();
            }
        }
        _ => {}
    }
}

pub(super) fn run_event(app: &AppHandle<Wry>, event: RunEvent) {
    match event {
        #[cfg(target_os = "macos")]
        RunEvent::Opened { urls } => {
            if let Some(requests) = app.try_state::<OpenRequests>() {
                let paths = urls.into_iter().filter_map(|url| url.to_file_path().ok());
                if let Ok(mut pending) = requests.0.lock() {
                    pending.extend(paths);
                }
                let _ = app.emit_to("main", "open-requests-available", ());
            }
        }
        RunEvent::ExitRequested {
            code: None, api, ..
        } if app.get_webview_window("main").is_some() && request_close(app) => api.prevent_exit(),
        _ => {}
    }
}

#[tauri::command]
pub(super) fn arm_close(close: State<'_, CloseState>) {
    close.armed.store(true, Ordering::Release);
}

#[tauri::command]
pub(super) fn finish_close(
    window: tauri::WebviewWindow,
    close: State<'_, CloseState>,
) -> Result<(), DesktopError> {
    close.allowed.store(true, Ordering::Release);
    if let Some(settings) = window
        .app_handle()
        .get_webview_window(super::settings::LABEL)
    {
        let _ = settings.close();
    }
    window.close().map_err(|_| {
        close.allowed.store(false, Ordering::Release);
        DesktopError::new(ErrorCode::HostUnavailable)
    })
}
