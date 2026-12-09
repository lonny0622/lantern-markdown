use std::sync::Arc;

use tauri::{State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

use crate::{
    contracts::{
        DesktopError, DiscardDraftInput, ErrorCode, FileSnapshot, SaveFileInput, SaveFileResult,
    },
    documents::Documents,
};

async fn with_documents<T: Send + 'static>(
    documents: State<'_, Arc<Documents>>,
    operation: impl FnOnce(&Documents) -> Result<T, ErrorCode> + Send + 'static,
) -> Result<T, DesktopError> {
    let documents = Arc::clone(&documents);
    tauri::async_runtime::spawn_blocking(move || operation(&documents).map_err(DesktopError::new))
        .await
        .map_err(|_| DesktopError::new(ErrorCode::HostUnavailable))?
}

#[tauri::command]
pub(crate) async fn pick_document(
    window: WebviewWindow,
    documents: State<'_, Arc<Documents>>,
    discard: Option<DiscardDraftInput>,
) -> Result<Option<FileSnapshot>, DesktopError> {
    with_documents(documents, move |documents| {
        let selection = window
            .dialog()
            .file()
            .set_title("打开 Markdown")
            .set_parent(&window)
            .add_filter(
                "Markdown 或文本",
                &["md", "markdown", "mdown", "mkd", "txt"],
            )
            .blocking_pick_file();
        let Some(selection) = selection else {
            return Ok(None);
        };
        let path = selection.into_path().map_err(|_| ErrorCode::InvalidInput)?;
        documents.open(&path, discard).map(Some)
    })
    .await
}

#[tauri::command]
pub(crate) async fn save_file(
    documents: State<'_, Arc<Documents>>,
    input: SaveFileInput,
) -> Result<SaveFileResult, DesktopError> {
    with_documents(documents, move |documents| documents.save(input)).await
}

#[tauri::command]
pub(crate) async fn recover_draft(
    documents: State<'_, Arc<Documents>>,
) -> Result<Option<FileSnapshot>, DesktopError> {
    with_documents(documents, Documents::recover_draft).await
}

#[tauri::command]
pub(crate) async fn checkpoint_draft(
    documents: State<'_, Arc<Documents>>,
    input: SaveFileInput,
) -> Result<(), DesktopError> {
    with_documents(documents, move |documents| {
        documents.checkpoint_draft(input)
    })
    .await
}
