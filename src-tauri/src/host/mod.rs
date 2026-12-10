mod lifecycle;
mod locale;
mod menu;
mod settings;

use std::{
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc,
    },
    thread,
    time::Duration,
};

use tauri::Manager;

use crate::{
    commands, documents::Documents, folders::Folders, preferences::PreferencesStore,
    translation::TranslationService, workspace::Workspace,
};

const WORKSPACE_STARTUP_TIMEOUT: Duration = Duration::from_secs(4);

pub(crate) fn run() -> tauri::Result<()> {
    let app = tauri::Builder::default()
        .on_menu_event(menu::dispatch)
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            let config = app.path().app_config_dir()?;
            let preferences = Arc::new(PreferencesStore::new(config.join("preferences.json")));
            locale::prepare(app.handle(), &preferences)?;
            app.manage(TranslationService::new(
                Arc::clone(&preferences),
                &app.config().identifier,
            ));
            app.manage(preferences);
            app.manage(Arc::new(Documents::with_history(
                config.join("recent-files.json"),
            )));
            app.manage(Arc::new(Folders::default()));
            app.manage(Arc::new(Workspace::new(config)?));
            app.manage(settings::SettingsWindow::default());
            lifecycle::setup(app.handle());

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
        .on_window_event(lifecycle::window_event)
        .invoke_handler(tauri::generate_handler![
            commands::get_theme,
            commands::set_theme,
            commands::get_locale,
            locale::set_locale,
            commands::show_workspace,
            settings::open_settings,
            settings::read_settings_page,
            settings::show_settings,
            settings::close_settings,
            commands::documents::copy_text,
            commands::documents::choose_files,
            commands::documents::choose_folders,
            commands::documents::list_folder,
            commands::documents::search_folders,
            commands::documents::recent_files,
            commands::documents::open_recent_file,
            commands::documents::open_folder_file,
            commands::documents::take_open_requests,
            commands::documents::read_file,
            commands::documents::open_document_link,
            commands::documents::open_web_link,
            commands::documents::save_file,
            commands::documents::save_as,
            commands::documents::replace_file,
            commands::documents::restore_workspace,
            commands::documents::checkpoint_workspace,
            commands::translation::get_translation_settings,
            commands::translation::save_translation_settings,
            commands::translation::test_translation_settings,
            commands::translation::translate,
            commands::translation::cancel_translation,
            lifecycle::arm_close,
            lifecycle::finish_close,
        ])
        .build(tauri::generate_context!())?;
    app.run(lifecycle::run_event);
    Ok(())
}
