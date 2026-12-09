use tauri::State;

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
    service: State<'_, TranslationService>,
    input: TranslationSettingsInput,
) -> Result<TranslationSettings, DesktopError> {
    service.save_settings(input).await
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
