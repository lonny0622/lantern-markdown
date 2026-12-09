mod legacy;
mod storage;

use std::{
    collections::{HashMap, HashSet},
    fs,
    path::PathBuf,
    sync::Mutex,
};

use crate::{
    contracts::{
        workspace::{
            Checkpoint, CheckpointReceipt, Draft, DraftFailure, Restoration, RestoredFolder,
            RestoredTab, Sidebars,
        },
        ErrorCode,
    },
    documents::{check_size, map_io, Documents},
    folders::{join_relative, Folders},
};
use storage::{Manifest, StoredFolder, StoredTab};

const MAX_FILE_TABS: usize = 128;
const MAX_VISUAL_RECOVERY_BYTES: usize = 32 * 1024 * 1024;

pub(crate) struct Workspace {
    directory: PathBuf,
    state: Mutex<Writer>,
    _lock: fs::File,
}

#[derive(Default)]
struct Writer {
    generation: u64,
    sequence: u64,
    writable: bool,
    drafts: HashMap<String, CommittedDraft>,
}

struct CommittedDraft {
    path: Option<PathBuf>,
    key: String,
    unreadable: bool,
}

fn remember_drafts(tabs: &[StoredTab]) -> HashMap<String, CommittedDraft> {
    tabs.iter()
        .filter_map(|tab| {
            let key = tab.draft.clone()?;
            Some((
                tab.tab_id.clone(),
                CommittedDraft {
                    path: tab.path.clone(),
                    key,
                    unreadable: false,
                },
            ))
        })
        .collect()
}

fn validate_draft(draft: &Draft, has_file: bool) -> Result<(), ErrorCode> {
    check_size(draft.markdown.as_bytes())?;
    let oversized = draft
        .visual_recovery
        .as_ref()
        .is_some_and(|recovery| recovery.document_json.len() > MAX_VISUAL_RECOVERY_BYTES);
    if oversized || draft.base_version.is_some() != has_file {
        return Err(ErrorCode::InvalidInput);
    }
    Ok(())
}

impl Workspace {
    pub(crate) fn new(directory: PathBuf) -> std::io::Result<Self> {
        fs::create_dir_all(&directory)?;
        let lock = fs::OpenOptions::new()
            .read(true)
            .write(true)
            .create(true)
            .truncate(false)
            .open(directory.join("workspace.lock"))?;
        // 进程退出即释放锁，两个实例不能同时替换清单和清理草稿。
        lock.try_lock()?;
        Ok(Self {
            directory,
            state: Mutex::default(),
            _lock: lock,
        })
    }

    pub(crate) fn restore(
        &self,
        documents: &Documents,
        folders: &Folders,
    ) -> Result<Restoration, ErrorCode> {
        let mut writer = self
            .state
            .lock()
            .map_err(|_| ErrorCode::StorageUnavailable)?;
        writer.generation += 1;
        writer.sequence = 0;
        writer.drafts.clear();
        let mut restoration = Restoration {
            generation: writer.generation,
            active_tab_id: None,
            tabs: vec![],
            folders: vec![],
            sidebars: Sidebars::default(),
            issues: vec![],
        };
        let manifest = storage::read_manifest(&self.directory);
        writer.writable = manifest.is_ok();
        match manifest {
            Ok(Some(manifest)) => {
                writer.drafts = remember_drafts(&manifest.tabs);
                self.restore_manifest(
                    manifest,
                    documents,
                    folders,
                    &mut restoration,
                    &mut writer.drafts,
                )?
            }
            Ok(None) => self.restore_legacy(documents, &mut restoration)?,
            Err(error) => restoration.issues.push(error),
        }
        Ok(restoration)
    }

    fn restore_manifest(
        &self,
        manifest: Manifest,
        documents: &Documents,
        folders: &Folders,
        result: &mut Restoration,
        committed_drafts: &mut HashMap<String, CommittedDraft>,
    ) -> Result<(), ErrorCode> {
        let mut used_ids: HashSet<String> =
            manifest.tabs.iter().map(|tab| tab.tab_id.clone()).collect();
        let mut used_files = HashSet::new();
        result.active_tab_id = manifest.active_tab_id;
        result.sidebars = manifest.sidebars;
        for stored in manifest.tabs {
            let mut issue = None;
            let mut draft = stored
                .draft
                .as_deref()
                .map(|key| storage::read_draft(&self.directory, key))
                .transpose()
                .unwrap_or_else(|error| {
                    if let Some(committed) = committed_drafts.get_mut(&stored.tab_id) {
                        committed.unreadable = true;
                    }
                    result.issues.push(error);
                    None
                });
            let file_id = stored
                .path
                .map(|path| documents.authorize_path(path))
                .transpose()?;
            let file = file_id.as_ref().and_then(|id| {
                documents
                    .read(id)
                    .inspect_err(|&error| {
                        issue = Some(error);
                    })
                    .ok()
            });
            if let (Some(draft_snapshot), Some(file)) = (&draft, &file) {
                if draft_snapshot.visual_recovery.is_none()
                    && draft_snapshot.markdown == file.markdown
                {
                    draft = None;
                }
            }
            let duplicate = file_id
                .as_ref()
                .is_some_and(|id| !used_files.insert(id.clone()));
            let conflict = draft.as_ref().is_some_and(|candidate| {
                file_id.is_some()
                    && (duplicate
                        || file.as_ref().is_none_or(|file| {
                            candidate.base_version.as_ref() != Some(&file.version)
                        }))
            });
            if conflict {
                let mut recovered_id = format!("recovered-{}", stored.tab_id);
                while !used_ids.insert(recovered_id.clone()) {
                    recovered_id.push('-');
                }
                if result.active_tab_id.as_ref() == Some(&stored.tab_id) {
                    result.active_tab_id = Some(recovered_id.clone());
                }
                let mut recovered = draft.take().expect("冲突判定要求有草稿");
                recovered.base_version = None;
                result.tabs.push(RestoredTab {
                    tab_id: recovered_id,
                    title: format!("{}（恢复草稿）", stored.title),
                    file_id: None,
                    file: None,
                    mode: stored.mode,
                    position: stored.position.clone(),
                    draft: Some(recovered),
                    issue: issue.or(Some(ErrorCode::FileConflict)),
                });
            }
            if !duplicate {
                result.tabs.push(RestoredTab {
                    tab_id: stored.tab_id,
                    title: stored.title,
                    file_id,
                    file,
                    mode: stored.mode,
                    position: stored.position,
                    draft,
                    issue,
                });
            } else if result.active_tab_id.as_ref() == Some(&stored.tab_id) {
                result.active_tab_id = result
                    .tabs
                    .iter()
                    .find(|tab| tab.file_id == file_id)
                    .map(|tab| tab.tab_id.clone());
            }
        }
        let mut seen_folders = HashSet::new();
        for folder in manifest.folders {
            if !seen_folders.insert(folder.path.clone()) {
                continue;
            }
            let issue = match fs::canonicalize(&folder.path) {
                Ok(path) if path == folder.path && path.is_dir() => None,
                Ok(_) => Some(ErrorCode::NotAuthorized),
                Err(error) => Some(map_io(error)),
            };
            result.folders.push(RestoredFolder {
                root: folders.restore(folder.path)?,
                expanded: folder.expanded,
                expanded_directories: folder.expanded_directories,
                issue,
            });
        }
        if result
            .active_tab_id
            .as_ref()
            .is_none_or(|active| !result.tabs.iter().any(|tab| &tab.tab_id == active))
        {
            result.active_tab_id = result.tabs.first().map(|tab| tab.tab_id.clone());
        }
        Ok(())
    }

    fn restore_legacy(
        &self,
        documents: &Documents,
        result: &mut Restoration,
    ) -> Result<(), ErrorCode> {
        let path = self.directory.join("prototype-draft.json");
        let previous = match legacy::read(&path) {
            Ok(Some(previous)) => previous,
            Ok(None) => return Ok(()),
            Err(error) => {
                result.issues.push(error);
                return Ok(());
            }
        };
        let title = previous
            .path
            .file_name()
            .and_then(|name| name.to_str())
            .unwrap_or("恢复草稿")
            .to_owned();
        let file = documents.open(&previous.path).ok();
        if file
            .as_ref()
            .is_some_and(|file| file.markdown == previous.markdown)
        {
            return Ok(());
        }
        let file = file.filter(|file| previous.verified && file.version == previous.version);
        let tab_id = "legacy-draft".to_owned();
        result.active_tab_id = Some(tab_id.clone());
        result.tabs.push(RestoredTab {
            tab_id,
            title,
            file_id: file.as_ref().map(|file| file.file_id.clone()),
            draft: Some(Draft {
                edit_revision: 1,
                base_version: file.as_ref().map(|file| file.version.clone()),
                markdown: previous.markdown,
                visual_recovery: None,
            }),
            issue: file.is_none().then_some(ErrorCode::FileConflict),
            file,
            mode: None,
            position: Default::default(),
        });
        Ok(())
    }

    pub(crate) fn checkpoint(
        &self,
        input: Checkpoint,
        documents: &Documents,
        folders: &Folders,
    ) -> Result<CheckpointReceipt, ErrorCode> {
        let mut writer = self
            .state
            .lock()
            .map_err(|_| ErrorCode::StorageUnavailable)?;
        if input.generation != writer.generation
            || input.sequence <= writer.sequence
            || input.generation == 0
        {
            return Err(ErrorCode::StaleCheckpoint);
        }
        if !writer.writable {
            return Err(ErrorCode::RecoveryIncompatible);
        }
        // 冲突恢复会为同一原标签新增一个独立草稿。文件配额不能阻止这些草稿再次落盘。
        if input
            .tabs
            .iter()
            .filter(|tab| tab.file_id.is_some())
            .count()
            > MAX_FILE_TABS
        {
            return Err(ErrorCode::InvalidInput);
        }
        let mut seen = HashSet::new();
        let mut tabs = Vec::with_capacity(input.tabs.len());
        let mut draft_failures = Vec::new();
        for tab in input.tabs {
            if tab.tab_id.is_empty() || tab.tab_id.len() > 128 || !seen.insert(tab.tab_id.clone()) {
                return Err(ErrorCode::InvalidInput);
            }
            let path = tab
                .file_id
                .as_deref()
                .map(|id| documents.path(id))
                .transpose()?;
            let previous = writer
                .drafts
                .get(&tab.tab_id)
                .filter(|draft| draft.path == path);
            let draft = match (tab.retain_draft, tab.draft) {
                (true, None) => previous
                    .map(|draft| draft.key.clone())
                    .ok_or(ErrorCode::StaleCheckpoint)
                    .map(Some),
                (false, Some(draft)) => validate_draft(&draft, path.is_some())
                    .and_then(|()| storage::write_draft(&self.directory, &draft))
                    .map(Some),
                (false, None) => Ok(previous
                    .filter(|draft| draft.unreadable)
                    .map(|draft| draft.key.clone())),
                (true, Some(_)) => Err(ErrorCode::InvalidInput),
            };
            let draft = draft.unwrap_or_else(|code| {
                draft_failures.push(DraftFailure {
                    tab_id: tab.tab_id.clone(),
                    code,
                });
                previous.map(|draft| draft.key.clone())
            });
            tabs.push(StoredTab {
                tab_id: tab.tab_id,
                title: tab.title,
                path,
                mode: tab.mode,
                position: tab.position,
                draft,
            });
        }
        let mut seen_folders = HashSet::new();
        let mut stored_folders = Vec::new();
        for folder in input.folders {
            let path = folders.path(&folder.folder_id)?;
            if !seen_folders.insert(path.clone()) {
                continue;
            }
            for expanded in &folder.expanded_directories {
                join_relative(&path, expanded)?;
            }
            stored_folders.push(StoredFolder {
                path,
                expanded: folder.expanded,
                expanded_directories: folder.expanded_directories,
            });
        }
        let active_tab_id = input.active_tab_id.filter(|id| seen.contains(id));
        let manifest = Manifest::new(
            input.sequence,
            active_tab_id,
            tabs,
            stored_folders,
            input.sidebars,
        );
        storage::write_manifest(&self.directory, &manifest)?;
        writer.sequence = input.sequence;
        let mut committed = remember_drafts(&manifest.tabs);
        for (tab_id, draft) in &mut committed {
            draft.unreadable = writer.drafts.get(tab_id).is_some_and(|previous| {
                previous.unreadable && previous.key == draft.key && previous.path == draft.path
            });
        }
        writer.drafts = committed;
        // 清理在清单提交之后进行。无法读取的草稿留在配置目录供手动恢复。
        storage::prune_drafts(&self.directory, &manifest);
        Ok(CheckpointReceipt {
            sequence: input.sequence,
            draft_failures,
        })
    }
}

#[cfg(test)]
mod tests;
