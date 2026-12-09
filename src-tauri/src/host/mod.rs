use std::{
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc,
    },
    thread,
    time::Duration,
};

use tauri::Manager;

use crate::{commands, documents::Documents, preferences::PreferencesStore};

const WORKSPACE_STARTUP_TIMEOUT: Duration = Duration::from_secs(4);

pub(crate) fn run() -> tauri::Result<()> {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let config = app.path().app_config_dir()?;
            app.manage(Arc::new(PreferencesStore::new(
                config.join("preferences.json"),
            )));
            app.manage(Arc::new(Documents::new(
                config.join("prototype-draft.json"),
            )));

            let shown = Arc::new(AtomicBool::new(false));
            app.manage(Arc::clone(&shown));
            if let Some(window) = app.get_webview_window("main") {
                // 前端资源加载或 IPC 失败时，也要显示可关闭的启动界面。
                thread::spawn(move || {
                    thread::sleep(WORKSPACE_STARTUP_TIMEOUT);
                    if !shown.load(Ordering::Acquire) && window.show().is_err() {
                        eprintln!("启动窗口显示失败: hostUnavailable");
                        window.app_handle().exit(1);
                    }
                });
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_theme,
            commands::set_theme,
            commands::show_workspace,
            commands::documents::pick_document,
            commands::documents::save_file,
            commands::documents::recover_draft,
            commands::documents::checkpoint_draft,
        ])
        .run(tauri::generate_context!())
}
