pub(crate) mod documents;
pub(crate) mod translation;

use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc,
};

use tauri::{AppHandle, Emitter, State, WebviewWindow};

use crate::{
    contracts::{DesktopError, ErrorCode, Locale, Theme},
    preferences::{PreferencesError, PreferencesStore},
};

pub(crate) async fn with_preferences<T: Send + 'static>(
    store: Arc<PreferencesStore>,
    operation: impl FnOnce(&PreferencesStore) -> Result<T, PreferencesError> + Send + 'static,
) -> Result<T, DesktopError> {
    let result = tauri::async_runtime::spawn_blocking(move || operation(&store))
        .await
        .map_err(|_| DesktopError::new(ErrorCode::HostUnavailable))?;

    result.map_err(|error| {
        let code = match error {
            PreferencesError::StorageUnavailable => ErrorCode::StorageUnavailable,
            PreferencesError::Damaged(_) => ErrorCode::PreferencesDamaged,
            PreferencesError::Incompatible => ErrorCode::RecoveryIncompatible,
        };
        eprintln!("偏好操作失败: {code:?}");
        DesktopError::new(code)
    })
}

#[tauri::command]
pub(crate) async fn get_locale(
    store: State<'_, Arc<PreferencesStore>>,
) -> Result<Locale, DesktopError> {
    with_preferences(Arc::clone(&store), PreferencesStore::locale).await
}

#[tauri::command]
pub(crate) async fn get_theme(
    store: State<'_, Arc<PreferencesStore>>,
) -> Result<Theme, DesktopError> {
    with_preferences(Arc::clone(&store), PreferencesStore::theme).await
}

#[tauri::command]
pub(crate) async fn set_theme(
    app: AppHandle,
    store: State<'_, Arc<PreferencesStore>>,
    theme: Theme,
) -> Result<(), DesktopError> {
    with_preferences(Arc::clone(&store), move |store| store.set_theme(theme)).await?;
    if let Err(error) = app.emit_to("main", "appearance-changed", theme) {
        eprintln!("同步外观偏好失败: {error}");
    }
    Ok(())
}

#[tauri::command]
pub(crate) fn show_workspace(
    window: WebviewWindow,
    shown: State<'_, Arc<AtomicBool>>,
) -> Result<(), DesktopError> {
    window
        .show()
        .map_err(|_| DesktopError::new(ErrorCode::HostUnavailable))?;
    shown.store(true, Ordering::Release);
    if window.set_focus().is_err() {
        eprintln!("启动窗口未获得焦点");
    }
    Ok(())
}
