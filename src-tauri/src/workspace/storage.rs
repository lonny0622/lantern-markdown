use serde::{de::DeserializeOwned, Deserialize, Serialize};
use std::{
    collections::HashSet,
    fs::{self, File},
    io::{self, Write},
    path::{Path, PathBuf},
};
use tempfile::NamedTempFile;

use crate::{
    contracts::{
        workspace::{Draft, Mode, Position, Sidebars},
        ErrorCode,
    },
    documents::{file_version, map_io},
};

const SCHEMA_VERSION: u32 = 1;

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Manifest {
    schema_version: u32,
    sequence: u64,
    pub(super) active_tab_id: Option<String>,
    pub(super) tabs: Vec<StoredTab>,
    #[serde(default)]
    pub(super) folders: Vec<StoredFolder>,
    #[serde(rename = "folderTree", skip_serializing)]
    legacy_folder_tree: Option<StoredFolder>,
    pub(super) sidebars: Sidebars,
}

impl Manifest {
    pub(super) fn new(
        sequence: u64,
        active_tab_id: Option<String>,
        tabs: Vec<StoredTab>,
        folders: Vec<StoredFolder>,
        sidebars: Sidebars,
    ) -> Self {
        Self {
            schema_version: SCHEMA_VERSION,
            sequence,
            active_tab_id,
            tabs,
            folders,
            legacy_folder_tree: None,
            sidebars,
        }
    }
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct StoredTab {
    pub(super) tab_id: String,
    pub(super) title: String,
    pub(super) path: Option<PathBuf>,
    pub(super) mode: Option<Mode>,
    pub(super) position: Position,
    pub(super) draft: Option<String>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct StoredFolder {
    pub(super) path: PathBuf,
    #[serde(default = "legacy_root_expanded")]
    pub(super) expanded: bool,
    pub(super) expanded_directories: Vec<Vec<String>>,
}

fn legacy_root_expanded() -> bool {
    true
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct DraftRecord {
    schema_version: u32,
    draft: Draft,
}

fn read_json<T: DeserializeOwned>(path: &Path) -> Result<Option<T>, ErrorCode> {
    let file = match File::open(path) {
        Ok(file) => file,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(map_io(error)),
    };
    serde_json::from_reader(io::BufReader::new(file))
        .map(Some)
        .map_err(|_| ErrorCode::RecoveryIncompatible)
}

pub(super) fn read_manifest(directory: &Path) -> Result<Option<Manifest>, ErrorCode> {
    let mut manifest = read_json::<Manifest>(&directory.join("workspace.json"))?;
    if manifest
        .as_ref()
        .is_some_and(|value| value.schema_version != SCHEMA_VERSION)
    {
        return Err(ErrorCode::RecoveryIncompatible);
    }
    if let Some(manifest) = manifest.as_mut().filter(|value| value.folders.is_empty()) {
        manifest.folders.extend(manifest.legacy_folder_tree.take());
    }
    Ok(manifest)
}

pub(super) fn write_manifest(directory: &Path, manifest: &Manifest) -> Result<(), ErrorCode> {
    let bytes = serde_json::to_vec(manifest).map_err(|_| ErrorCode::StorageUnavailable)?;
    write_record(&directory.join("workspace.json"), &bytes, true)
}

fn draft_path(directory: &Path, key: &str) -> Result<PathBuf, ErrorCode> {
    if key.len() != 64 || !key.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err(ErrorCode::RecoveryIncompatible);
    }
    Ok(directory.join("drafts").join(format!("{key}.json")))
}

pub(super) fn read_draft(directory: &Path, key: &str) -> Result<Draft, ErrorCode> {
    let path = draft_path(directory, key)?;
    let bytes = fs::read(path).map_err(map_io)?;
    if file_version(&bytes) != key {
        return Err(ErrorCode::RecoveryIncompatible);
    }
    let record: DraftRecord =
        serde_json::from_slice(&bytes).map_err(|_| ErrorCode::RecoveryIncompatible)?;
    if record.schema_version != SCHEMA_VERSION {
        return Err(ErrorCode::RecoveryIncompatible);
    }
    Ok(record.draft)
}

pub(super) fn write_draft(directory: &Path, draft: &Draft) -> Result<String, ErrorCode> {
    let bytes = serde_json::to_vec(&DraftRecord {
        schema_version: SCHEMA_VERSION,
        draft: draft.clone(),
    })
    .map_err(|_| ErrorCode::StorageUnavailable)?;
    let key = file_version(&bytes);
    let path = draft_path(directory, &key)?;
    if path.exists() {
        read_draft(directory, &key)?;
    } else {
        write_record(&path, &bytes, false)?;
    }
    Ok(key)
}

fn write_record(path: &Path, bytes: &[u8], replace: bool) -> Result<(), ErrorCode> {
    let parent = path.parent().ok_or(ErrorCode::InvalidInput)?;
    fs::create_dir_all(parent).map_err(map_io)?;
    let mut pending = NamedTempFile::new_in(parent).map_err(map_io)?;
    pending.write_all(bytes).map_err(map_io)?;
    pending.as_file().sync_all().map_err(map_io)?;
    if replace {
        pending.persist(path).map_err(|error| map_io(error.error))?;
    } else {
        pending
            .persist_noclobber(path)
            .map_err(|error| map_io(error.error))?;
    }
    #[cfg(unix)]
    File::open(parent)
        .and_then(|directory| directory.sync_all())
        .map_err(|_| ErrorCode::WriteUncertain)?;
    Ok(())
}

pub(super) fn prune_drafts(directory: &Path, manifest: &Manifest) {
    let used: HashSet<_> = manifest
        .tabs
        .iter()
        .filter_map(|tab| tab.draft.as_deref())
        .collect();
    let Ok(entries) = fs::read_dir(directory.join("drafts")) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().is_none_or(|extension| extension != "json") {
            continue;
        }
        let Some(key) = path.file_stem().and_then(|name| name.to_str()) else {
            continue;
        };
        if !used.contains(key) && read_draft(directory, key).is_ok() {
            let _ = fs::remove_file(path);
        }
    }
}
