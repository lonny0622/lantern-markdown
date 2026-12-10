use std::{path::PathBuf, sync::Arc};

use tauri::{State, WebviewWindow};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_dialog::DialogExt;

use crate::{
    contracts::{
        workspace::{
            Checkpoint, CheckpointReceipt, FolderEntry, FolderInput, FolderSearchResult, OpenBatch,
            OpenFailure, OpenedFolders, RecentFile, ReplaceFileInput, Restoration, SaveAsInput,
            SaveAsOutcome, SaveAsResult,
        },
        DesktopError, ErrorCode, FileSnapshot, SaveFileInput, SaveFileResult,
    },
    documents::{is_markdown, links, Documents, OpenRequests, MARKDOWN_EXTENSIONS},
    folders::Folders,
    localization::{messages, LocaleState},
    workspace::Workspace,
};

async fn blocking<T: Send + 'static>(
    operation: impl FnOnce() -> Result<T, ErrorCode> + Send + 'static,
) -> Result<T, DesktopError> {
    tauri::async_runtime::spawn_blocking(move || operation().map_err(DesktopError::new))
        .await
        .map_err(|_| DesktopError::new(ErrorCode::HostUnavailable))?
}

fn open_batch(documents: &Documents, paths: Vec<PathBuf>) -> OpenBatch {
    let mut batch = OpenBatch::default();
    for path in paths {
        let result = if is_markdown(&path) {
            documents.open(&path)
        } else {
            Err(ErrorCode::InvalidInput)
        };
        match result {
            Ok(file) => batch.files.push(file),
            Err(error) => batch.failures.push(OpenFailure {
                display_path: path.to_string_lossy().into_owned(),
                error: DesktopError::new(error),
            }),
        }
    }
    batch
}

#[tauri::command]
pub(crate) async fn choose_files(
    window: WebviewWindow,
    documents: State<'_, Arc<Documents>>,
    locale: State<'_, LocaleState>,
) -> Result<OpenBatch, DesktopError> {
    let documents = Arc::clone(&documents);
    let text = messages(locale.get());
    blocking(move || {
        let selection = window
            .dialog()
            .file()
            .set_title(&text.pick_documents)
            .set_parent(&window)
            .add_filter(&text.pick_document_types, MARKDOWN_EXTENSIONS)
            .blocking_pick_files();
        let paths = selection
            .unwrap_or_default()
            .into_iter()
            .filter_map(|path| path.into_path().ok())
            .collect();
        Ok(open_batch(&documents, paths))
    })
    .await
}

#[tauri::command]
pub(crate) async fn take_open_requests(
    documents: State<'_, Arc<Documents>>,
    pending: State<'_, OpenRequests>,
) -> Result<OpenBatch, DesktopError> {
    let paths = std::mem::take(
        &mut *pending
            .0
            .lock()
            .map_err(|_| DesktopError::new(ErrorCode::HostUnavailable))?,
    );
    let documents = Arc::clone(&documents);
    blocking(move || Ok(open_batch(&documents, paths))).await
}

#[tauri::command]
pub(crate) async fn choose_folders(
    window: WebviewWindow,
    folders: State<'_, Arc<Folders>>,
    locale: State<'_, LocaleState>,
) -> Result<OpenedFolders, DesktopError> {
    let folders = Arc::clone(&folders);
    let text = messages(locale.get());
    blocking(move || {
        let selection = window
            .dialog()
            .file()
            .set_title(&text.pick_folder)
            .set_parent(&window)
            .blocking_pick_folders()
            .unwrap_or_default();
        let mut batch = OpenedFolders::default();
        for path in selection
            .into_iter()
            .filter_map(|path| path.into_path().ok())
        {
            match folders.open(&path) {
                Ok(folder) => batch.folders.push(folder),
                Err(error) => batch.failures.push(OpenFailure {
                    display_path: path.to_string_lossy().into_owned(),
                    error: DesktopError::new(error),
                }),
            }
        }
        Ok(batch)
    })
    .await
}

#[tauri::command]
pub(crate) async fn list_folder(
    folders: State<'_, Arc<Folders>>,
    input: FolderInput,
) -> Result<Vec<FolderEntry>, DesktopError> {
    let folders = Arc::clone(&folders);
    blocking(move || folders.list(input)).await
}

#[tauri::command]
pub(crate) async fn copy_text(window: WebviewWindow, text: String) -> Result<(), DesktopError> {
    if window.label() != "main" {
        return Err(DesktopError::new(ErrorCode::NotAuthorized));
    }
    crate::documents::check_size(text.as_bytes()).map_err(DesktopError::new)?;
    let target = window.clone();
    let (sent, result) = tokio::sync::oneshot::channel();
    window
        .run_on_main_thread(move || {
            // 在同一线程更新剪贴板，避免与 macOS WebView 的剪贴板观察竞争。
            let copied = target
                .clipboard()
                .write_text(text)
                .map_err(|_| DesktopError::new(ErrorCode::HostUnavailable));
            let _ = sent.send(copied);
        })
        .map_err(|_| DesktopError::new(ErrorCode::HostUnavailable))?;
    result
        .await
        .map_err(|_| DesktopError::new(ErrorCode::HostUnavailable))?
}

#[tauri::command]
pub(crate) async fn search_folders(
    folders: State<'_, Arc<Folders>>,
    folder_ids: Vec<String>,
    query: String,
) -> Result<FolderSearchResult, DesktopError> {
    let folders = Arc::clone(&folders);
    let generation = folders.begin_search();
    blocking(move || folders.search(generation, folder_ids, &query)).await
}

#[tauri::command]
pub(crate) async fn recent_files(
    documents: State<'_, Arc<Documents>>,
) -> Result<Vec<RecentFile>, DesktopError> {
    let documents = Arc::clone(&documents);
    blocking(move || documents.recent_files()).await
}

#[tauri::command]
pub(crate) async fn open_recent_file(
    documents: State<'_, Arc<Documents>>,
    id: String,
) -> Result<FileSnapshot, DesktopError> {
    let documents = Arc::clone(&documents);
    blocking(move || documents.open_recent_file(&id)).await
}

#[tauri::command]
pub(crate) async fn open_folder_file(
    folders: State<'_, Arc<Folders>>,
    documents: State<'_, Arc<Documents>>,
    input: FolderInput,
) -> Result<FileSnapshot, DesktopError> {
    let folders = Arc::clone(&folders);
    let documents = Arc::clone(&documents);
    blocking(move || documents.open(&folders.selected_file(&input)?)).await
}

#[tauri::command]
pub(crate) async fn read_file(
    documents: State<'_, Arc<Documents>>,
    file_id: String,
) -> Result<FileSnapshot, DesktopError> {
    let documents = Arc::clone(&documents);
    blocking(move || documents.read(&file_id)).await
}

#[tauri::command]
pub(crate) async fn open_document_link(
    documents: State<'_, Arc<Documents>>,
    folders: State<'_, Arc<Folders>>,
    file_id: String,
    relative: String,
    folder_ids: Vec<String>,
) -> Result<FileSnapshot, DesktopError> {
    let documents = Arc::clone(&documents);
    let folders = Arc::clone(&folders);
    blocking(move || {
        let source = documents.path(&file_id)?;
        let roots = folder_ids
            .iter()
            .map(|id| folders.path(id))
            .collect::<Result<Vec<_>, _>>()?;
        let root = roots
            .iter()
            .filter(|root| source.starts_with(root))
            .max_by_key(|root| root.components().count());
        documents.open(&links::resolve_document_link(
            &source,
            &relative,
            root.map(PathBuf::as_path),
        )?)
    })
    .await
}

#[tauri::command]
pub(crate) async fn open_web_link(url: String) -> Result<(), DesktopError> {
    blocking(move || links::open_web_link(&url)).await
}

#[tauri::command]
pub(crate) async fn save_file(
    documents: State<'_, Arc<Documents>>,
    input: SaveFileInput,
) -> Result<SaveFileResult, DesktopError> {
    let documents = Arc::clone(&documents);
    blocking(move || documents.save(input)).await
}

#[tauri::command]
pub(crate) async fn save_as(
    window: WebviewWindow,
    documents: State<'_, Arc<Documents>>,
    input: SaveAsInput,
    locale: State<'_, LocaleState>,
) -> Result<Option<SaveAsOutcome>, DesktopError> {
    let documents = Arc::clone(&documents);
    let text = messages(locale.get());
    blocking(move || {
        let selected = window
            .dialog()
            .file()
            .set_title(&text.pick_save_as)
            .set_parent(&window)
            .add_filter("Markdown", MARKDOWN_EXTENSIONS)
            .set_file_name(input.suggested_name)
            .blocking_save_file();
        selected
            .map(|target| {
                let path = target.into_path().map_err(|_| ErrorCode::InvalidInput)?;
                if !is_markdown(&path) {
                    return Err(ErrorCode::InvalidInput);
                }
                documents.save_as(
                    &path,
                    input.markdown,
                    input.edit_revision,
                    &input.open_file_ids,
                )
            })
            .transpose()
    })
    .await
}

#[tauri::command]
pub(crate) async fn replace_file(
    documents: State<'_, Arc<Documents>>,
    input: ReplaceFileInput,
) -> Result<SaveAsResult, DesktopError> {
    let documents = Arc::clone(&documents);
    blocking(move || documents.replace_file(input)).await
}

#[tauri::command]
pub(crate) async fn restore_workspace(
    documents: State<'_, Arc<Documents>>,
    folders: State<'_, Arc<Folders>>,
    workspace: State<'_, Arc<Workspace>>,
) -> Result<Restoration, DesktopError> {
    let documents = Arc::clone(&documents);
    let folders = Arc::clone(&folders);
    let workspace = Arc::clone(&workspace);
    blocking(move || {
        let restored = workspace.restore(&documents, &folders)?;
        documents.seed_history(&restored);
        Ok(restored)
    })
    .await
}

#[tauri::command]
pub(crate) async fn checkpoint_workspace(
    documents: State<'_, Arc<Documents>>,
    folders: State<'_, Arc<Folders>>,
    workspace: State<'_, Arc<Workspace>>,
    input: Checkpoint,
) -> Result<CheckpointReceipt, DesktopError> {
    let documents = Arc::clone(&documents);
    let folders = Arc::clone(&folders);
    let workspace = Arc::clone(&workspace);
    blocking(move || workspace.checkpoint(input, &documents, &folders)).await
}
