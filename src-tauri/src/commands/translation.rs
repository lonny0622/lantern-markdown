use tauri::{AppHandle, Emitter, State};

use crate::{
    contracts::{
        translation::{
            TranslationRequest, TranslationResult, TranslationSample, TranslationSettings,
            TranslationSettingsInput,
        },
        DesktopError,
    },
    translation::TranslationService,
};

#[tauri::command]
pub(crate) async fn get_translation_settings(
    service: State<'_, TranslationService>,
) -> Result<TranslationSettings, DesktopError> {
    service.get_settings().await
}

#[tauri::command]
pub(crate) async fn save_translation_settings(
    app: AppHandle,
    service: State<'_, TranslationService>,
    input: TranslationSettingsInput,
) -> Result<TranslationSettings, DesktopError> {
    let settings = service.save_settings(input).await?;
    if let Err(error) = app.emit_to("main", "translation-settings-changed", &settings) {
        eprintln!("同步翻译偏好失败: {error}");
    }
    Ok(settings)
}

#[tauri::command]
pub(crate) async fn test_translation_settings(
    service: State<'_, TranslationService>,
    input: TranslationSettingsInput,
) -> Result<TranslationSample, DesktopError> {
    service.test_settings(input).await
}

#[tauri::command]
pub(crate) async fn translate(
    service: State<'_, TranslationService>,
    input: TranslationRequest,
) -> Result<TranslationResult, DesktopError> {
    service.translate(input).await
}

#[tauri::command]
pub(crate) fn cancel_translation(
    service: State<'_, TranslationService>,
    request_id: String,
) -> Result<(), DesktopError> {
    service.cancel(&request_id)
}
