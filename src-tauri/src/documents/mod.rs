mod draft;

use std::{
    fs::{self, File},
    io::{self, Read, Write},
    path::{Path, PathBuf},
    sync::Mutex,
};

use sha2::{Digest, Sha256};
use tempfile::NamedTempFile;

use crate::contracts::{DiscardDraftInput, ErrorCode, FileSnapshot, SaveFileInput, SaveFileResult};

const MAX_DOCUMENT_BYTES: u64 = 8 * 1024 * 1024;

pub(crate) struct Documents {
    session: Mutex<Session>,
    draft_path: PathBuf,
}

#[derive(Default)]
struct Session {
    next_id: u64,
    active: Option<AuthorizedDocument>,
}

struct AuthorizedDocument {
    file_id: String,
    path: PathBuf,
    version: String,
    persisted_revision: Option<u64>,
    recovery_unverified: bool,
}

impl Documents {
    pub(crate) fn new(draft_path: PathBuf) -> Self {
        Self {
            session: Mutex::default(),
            draft_path,
        }
    }

    pub(crate) fn open(
        &self,
        selected_path: &Path,
        discard: Option<DiscardDraftInput>,
    ) -> Result<FileSnapshot, ErrorCode> {
        let mut session = self
            .session
            .lock()
            .map_err(|_| ErrorCode::StorageUnavailable)?;
        let path = fs::canonicalize(selected_path).map_err(map_io)?;
        let bytes = read_document(&path)?;
        let version = file_version(&bytes);
        let markdown = String::from_utf8(bytes).map_err(|_| ErrorCode::UnsupportedEncoding)?;
        // 先读成功选中的文件，再处理本次明确同意放弃的旧草稿。
        if let Some(discard) = discard {
            let active = session.authorized(&discard.file_id, &discard.expected_version)?;
            draft::remove_saved(&self.draft_path, &active.path, &active.version)?;
        }
        Ok(session.authorize(path, selected_path, markdown, version))
    }

    pub(crate) fn recover_draft(&self) -> Result<Option<FileSnapshot>, ErrorCode> {
        let mut session = self
            .session
            .lock()
            .map_err(|_| ErrorCode::StorageUnavailable)?;
        let Some(draft) = draft::read(&self.draft_path)? else {
            return Ok(None);
        };
        let current = read_authorized_path(&draft.path);
        if current
            .as_ref()
            .is_ok_and(|bytes| bytes == draft.markdown.as_bytes())
        {
            draft::remove_saved(&self.draft_path, &draft.path, &draft.version)?;
            return Ok(None);
        }
        let recovery_conflict = !current.is_ok_and(|bytes| file_version(&bytes) == draft.version);
        let display_path = draft.path.clone();
        let mut snapshot =
            session.authorize(draft.path, &display_path, draft.markdown, draft.version);
        snapshot.recovery_conflict = recovery_conflict;
        snapshot.recovery_unverified = !draft.verified;
        if let Some(active) = &mut session.active {
            active.recovery_unverified = snapshot.recovery_unverified;
        }
        Ok(Some(snapshot))
    }

    pub(crate) fn checkpoint_draft(&self, input: SaveFileInput) -> Result<(), ErrorCode> {
        let mut session = self
            .session
            .lock()
            .map_err(|_| ErrorCode::StorageUnavailable)?;
        let document = session.authorized(&input.file_id, &input.expected_version)?;
        if document.recovery_unverified {
            return Err(ErrorCode::RecoveryIncompatible);
        }
        if document
            .persisted_revision
            .is_some_and(|revision| revision >= input.edit_revision)
        {
            return Ok(());
        }
        check_size(input.markdown.as_bytes())?;
        let draft = draft::Draft::new(
            document.path.clone(),
            document.version.clone(),
            input.markdown,
        );
        draft::write(&self.draft_path, &draft)?;
        document.persisted_revision = Some(input.edit_revision);
        Ok(())
    }

    pub(crate) fn save(&self, input: SaveFileInput) -> Result<SaveFileResult, ErrorCode> {
        let mut session = self
            .session
            .lock()
            .map_err(|_| ErrorCode::StorageUnavailable)?;
        let document = session.authorized(&input.file_id, &input.expected_version)?;
        if document.recovery_unverified {
            return Err(ErrorCode::RecoveryIncompatible);
        }
        let path = &document.path;
        let metadata = fs::metadata(path).map_err(map_io)?;
        let current = read_verified(path, &input.expected_version)?;
        let changed = input.markdown.as_bytes();
        check_size(changed)?;
        if current != changed {
            if metadata.permissions().readonly() {
                return Err(ErrorCode::NotAuthorized);
            }
            // 在同目录替换前也核对当前身份对原文件的写权限。
            fs::OpenOptions::new()
                .write(true)
                .open(path)
                .map_err(map_io)?;
            let parent = path.parent().ok_or(ErrorCode::InvalidInput)?;
            let mut pending = NamedTempFile::new_in(parent).map_err(map_io)?;
            pending.write_all(changed).map_err(map_io)?;
            pending
                .as_file()
                .set_permissions(metadata.permissions())
                .map_err(map_io)?;
            pending.as_file().sync_all().map_err(map_io)?;
            // 重新核对外部修改，避免准备临时文件期间覆盖新版本。
            read_verified(path, &input.expected_version)?;
            pending.persist(path).map_err(|error| map_io(error.error))?;
        }

        // 文件已写入。清理失败时保留草稿，由下次恢复时的版本检查识别。
        if let Err(error) = draft::remove_saved(&self.draft_path, path, &input.expected_version) {
            eprintln!("样机草稿清理失败: {error:?}");
        }
        document.version = file_version(changed);
        document.persisted_revision = Some(input.edit_revision);
        Ok(SaveFileResult {
            version: document.version.clone(),
            edit_revision: input.edit_revision,
        })
    }
}

impl Session {
    fn authorize(
        &mut self,
        path: PathBuf,
        display_path: &Path,
        markdown: String,
        version: String,
    ) -> FileSnapshot {
        self.next_id += 1;
        let file_id = self.next_id.to_string();
        self.active = Some(AuthorizedDocument {
            file_id: file_id.clone(),
            path,
            version: version.clone(),
            persisted_revision: None,
            recovery_unverified: false,
        });
        FileSnapshot {
            file_id,
            display_path: display_path.to_string_lossy().into_owned(),
            markdown,
            version,
            recovery_conflict: false,
            recovery_unverified: false,
        }
    }

    fn authorized(
        &mut self,
        file_id: &str,
        expected_version: &str,
    ) -> Result<&mut AuthorizedDocument, ErrorCode> {
        let active = self
            .active
            .as_mut()
            .filter(|active| active.file_id == file_id)
            .ok_or(ErrorCode::NotAuthorized)?;
        if active.version != expected_version {
            return Err(ErrorCode::FileConflict);
        }
        Ok(active)
    }
}

fn check_size(bytes: &[u8]) -> Result<(), ErrorCode> {
    if bytes.len() as u64 > MAX_DOCUMENT_BYTES {
        return Err(ErrorCode::InvalidInput);
    }
    Ok(())
}

fn read_document(path: &Path) -> Result<Vec<u8>, ErrorCode> {
    let file = File::open(path).map_err(map_io)?;
    let metadata = file.metadata().map_err(map_io)?;
    if !metadata.is_file() || metadata.len() > MAX_DOCUMENT_BYTES {
        return Err(ErrorCode::InvalidInput);
    }
    let mut bytes = Vec::new();
    file.take(MAX_DOCUMENT_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(map_io)?;
    if bytes.len() as u64 > MAX_DOCUMENT_BYTES {
        return Err(ErrorCode::InvalidInput);
    }
    Ok(bytes)
}

fn read_authorized_path(path: &Path) -> Result<Vec<u8>, ErrorCode> {
    if fs::canonicalize(path).map_err(map_io)? != path {
        return Err(ErrorCode::FileConflict);
    }
    read_document(path)
}

fn read_verified(path: &Path, expected_version: &str) -> Result<Vec<u8>, ErrorCode> {
    let bytes = read_authorized_path(path)?;
    if file_version(&bytes) != expected_version {
        return Err(ErrorCode::FileConflict);
    }
    Ok(bytes)
}

fn file_version(bytes: &[u8]) -> String {
    use std::fmt::Write as _;

    let digest = Sha256::digest(bytes);
    let mut version = String::with_capacity(digest.len() * 2);
    for byte in digest {
        write!(version, "{byte:02x}").expect("向内存字符串写入不会失败");
    }
    version
}

fn map_io(error: io::Error) -> ErrorCode {
    match error.kind() {
        io::ErrorKind::NotFound => ErrorCode::NotFound,
        io::ErrorKind::PermissionDenied => ErrorCode::NotAuthorized,
        _ => ErrorCode::StorageUnavailable,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reload_reissues_authorization_and_open_only_discards_an_explicitly_selected_draft() {
        let directory = tempfile::tempdir().unwrap();
        let first = directory.path().join("first.md");
        let second = directory.path().join("second.md");
        let draft_path = directory.path().join("draft.json");
        fs::write(&first, "original").unwrap();
        fs::write(&second, "other").unwrap();
        let documents = Documents::new(draft_path.clone());
        let file = documents.open(&first, None).unwrap();
        let input = |file: &FileSnapshot| SaveFileInput {
            file_id: file.file_id.clone(),
            expected_version: file.version.clone(),
            markdown: "changed".into(),
            edit_revision: 2,
        };
        documents.checkpoint_draft(input(&file)).unwrap();

        let restored = documents.recover_draft().unwrap().unwrap();
        assert_ne!(restored.file_id, file.file_id);
        assert_eq!(restored.markdown, "changed");
        assert!(matches!(
            documents.checkpoint_draft(input(&file)),
            Err(ErrorCode::NotAuthorized)
        ));
        let other = documents.open(&second, None).unwrap();
        assert!(matches!(
            documents.checkpoint_draft(input(&other)),
            Err(ErrorCode::DraftInUse)
        ));
        assert_eq!(
            documents.recover_draft().unwrap().unwrap().markdown,
            "changed"
        );

        let restored = documents.recover_draft().unwrap().unwrap();
        let discard = || DiscardDraftInput {
            file_id: restored.file_id.clone(),
            expected_version: restored.version.clone(),
        };
        assert!(documents
            .open(&directory.path().join("missing.md"), Some(discard()))
            .is_err());
        assert!(draft_path.exists());
        documents.open(&second, Some(discard())).unwrap();
        assert!(!draft_path.exists());
        assert_eq!(fs::read_to_string(first).unwrap(), "original");
    }

    #[test]
    fn legacy_unverified_draft_is_recoverable_but_cannot_be_saved_or_replaced() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("sample.md");
        let draft_path = directory.path().join("draft.json");
        let original = b"# Original\n";
        fs::write(&path, original).unwrap();
        let legacy = serde_json::json!({
            "schemaVersion": 1,
            "path": fs::canonicalize(&path).unwrap(),
            "version": file_version(original),
            "markdown": "# Candidate\n",
        });
        fs::write(&draft_path, legacy.to_string()).unwrap();
        let documents = Documents::new(draft_path.clone());
        let restored = documents.recover_draft().unwrap().unwrap();
        assert!(restored.recovery_unverified);
        let input = || SaveFileInput {
            file_id: restored.file_id.clone(),
            expected_version: restored.version.clone(),
            markdown: restored.markdown.clone(),
            edit_revision: 1,
        };
        assert!(matches!(
            documents.save(input()),
            Err(ErrorCode::RecoveryIncompatible)
        ));
        assert!(matches!(
            documents.checkpoint_draft(input()),
            Err(ErrorCode::RecoveryIncompatible)
        ));
        assert_eq!(fs::read(path).unwrap(), original);
        assert_eq!(fs::read_to_string(draft_path).unwrap(), legacy.to_string());
    }

    #[test]
    fn keeps_unrecognized_draft_when_other_documents_are_edited_or_saved() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("sample.md");
        let draft_path = folder.path().join("draft.json");
        let unsupported = br#"{"schemaVersion":2,"draft":"keep this"}"#;
        fs::write(&path, "original").unwrap();
        fs::write(&draft_path, unsupported).unwrap();
        let documents = Documents::new(draft_path.clone());
        assert!(matches!(
            documents.recover_draft(),
            Err(ErrorCode::RecoveryIncompatible)
        ));
        let snapshot = documents.open(&path, None).unwrap();
        let input = || SaveFileInput {
            file_id: snapshot.file_id.clone(),
            expected_version: snapshot.version.clone(),
            markdown: "edited".into(),
            edit_revision: 1,
        };
        assert!(matches!(
            documents.checkpoint_draft(input()),
            Err(ErrorCode::RecoveryIncompatible)
        ));
        documents.save(input()).unwrap();
        assert_eq!(fs::read(&draft_path).unwrap(), unsupported);
        assert_eq!(fs::read_to_string(&path).unwrap(), "edited");
        assert!(documents.open(&path, None).is_ok());
    }

    #[test]
    fn retains_bom_and_crlf_when_unchanged_and_refuses_external_edits() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("sample.md");
        let original = "\u{feff}# 标题\r\n\r\n正文\r\n";
        fs::write(&path, original).unwrap();

        let service = Documents::new(folder.path().join("draft.json"));
        let snapshot = service.open(&path, None).unwrap();
        let save = || SaveFileInput {
            file_id: snapshot.file_id.clone(),
            expected_version: snapshot.version.clone(),
            markdown: snapshot.markdown.clone(),
            edit_revision: 1,
        };
        let unchanged = service.save(save()).unwrap();
        assert_eq!(unchanged.version, snapshot.version);
        assert_eq!(fs::read(&path).unwrap(), original.as_bytes());

        fs::write(&path, "外部编辑").unwrap();
        assert!(matches!(service.save(save()), Err(ErrorCode::FileConflict)));
        assert_eq!(fs::read_to_string(&path).unwrap(), "外部编辑");
    }

    #[test]
    fn updates_selected_file_and_rejects_an_unissued_identifier() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("sample.md");
        fs::write(&path, "initial").unwrap();
        let service = Documents::new(folder.path().join("draft.json"));
        let snapshot = service.open(&path, None).unwrap();
        let result = service
            .save(SaveFileInput {
                file_id: snapshot.file_id,
                expected_version: snapshot.version,
                markdown: "changed".into(),
                edit_revision: 2,
            })
            .unwrap();
        assert_eq!(result.edit_revision, 2);
        assert_eq!(fs::read_to_string(&path).unwrap(), "changed");

        assert!(matches!(
            service.save(SaveFileInput {
                file_id: "unissued".into(),
                expected_version: result.version,
                markdown: "wrong".into(),
                edit_revision: 3,
            }),
            Err(ErrorCode::NotAuthorized)
        ));
    }

    #[test]
    fn restores_checkpoint_after_restart_and_clears_it_after_save() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("sample.md");
        let draft_path = folder.path().join("draft.json");
        fs::write(&path, "on disk").unwrap();
        let service = Documents::new(draft_path.clone());
        let snapshot = service.open(&path, None).unwrap();
        service
            .checkpoint_draft(SaveFileInput {
                file_id: snapshot.file_id,
                expected_version: snapshot.version,
                markdown: "已选词".into(),
                edit_revision: 1,
            })
            .unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), "on disk");

        let restarted = Documents::new(draft_path.clone());
        let draft = restarted.recover_draft().unwrap().unwrap();
        assert_eq!(draft.markdown, "已选词");
        restarted
            .save(SaveFileInput {
                file_id: draft.file_id,
                expected_version: draft.version,
                markdown: draft.markdown,
                edit_revision: 2,
            })
            .unwrap();
        assert!(!draft_path.exists());
        assert_eq!(fs::read_to_string(&path).unwrap(), "已选词");
    }

    #[test]
    fn recovers_conflicting_draft_for_copying_and_protects_external_version() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("sample.md");
        let draft_path = folder.path().join("draft.json");
        fs::write(&path, "original").unwrap();
        let service = Documents::new(draft_path.clone());
        let snapshot = service.open(&path, None).unwrap();
        service
            .checkpoint_draft(SaveFileInput {
                file_id: snapshot.file_id,
                expected_version: snapshot.version,
                markdown: "draft".into(),
                edit_revision: 1,
            })
            .unwrap();
        fs::write(&path, "external version").unwrap();

        let restarted = Documents::new(draft_path);
        let draft = restarted.recover_draft().unwrap().unwrap();
        assert!(draft.recovery_conflict);
        assert_eq!(draft.markdown, "draft");
        assert!(matches!(
            restarted.save(SaveFileInput {
                file_id: draft.file_id,
                expected_version: draft.version,
                markdown: draft.markdown,
                edit_revision: 1,
            }),
            Err(ErrorCode::FileConflict)
        ));
        assert_eq!(fs::read_to_string(path).unwrap(), "external version");
    }
}
