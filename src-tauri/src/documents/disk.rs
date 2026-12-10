use crate::contracts::ErrorCode;
use sha2::{Digest, Sha256};
use std::{
    fs::{self, File},
    io::{self, Read, Write},
    path::Path,
};
use tempfile::NamedTempFile;

const MAX_DOCUMENT_BYTES: u64 = 8 * 1024 * 1024;

pub(crate) fn check_size(bytes: &[u8]) -> Result<(), ErrorCode> {
    if bytes.len() as u64 > MAX_DOCUMENT_BYTES {
        return Err(ErrorCode::InvalidInput);
    }
    Ok(())
}

fn read_document(path: &Path) -> Result<Vec<u8>, ErrorCode> {
    if !fs::metadata(path).map_err(map_io)?.is_file() {
        return Err(ErrorCode::InvalidInput);
    }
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

pub(super) fn verify_canonical_path(path: &Path) -> Result<(), ErrorCode> {
    if fs::canonicalize(path).map_err(map_io)? != path {
        return Err(ErrorCode::FileConflict);
    }
    Ok(())
}

pub(super) fn read_authorized_path(path: &Path) -> Result<Vec<u8>, ErrorCode> {
    verify_canonical_path(path)?;
    read_document(path)
}

fn read_verified(path: &Path, expected_version: &str) -> Result<Vec<u8>, ErrorCode> {
    let bytes = read_authorized_path(path)?;
    if file_version(&bytes) != expected_version {
        return Err(ErrorCode::FileConflict);
    }
    Ok(bytes)
}

pub(crate) fn file_version(bytes: &[u8]) -> String {
    use std::fmt::Write as _;

    let digest = Sha256::digest(bytes);
    let mut version = String::with_capacity(digest.len() * 2);
    for byte in digest {
        write!(version, "{byte:02x}").expect("向内存字符串写入不会失败");
    }
    version
}

pub(crate) fn map_io(error: io::Error) -> ErrorCode {
    match error.kind() {
        io::ErrorKind::NotFound => ErrorCode::NotFound,
        io::ErrorKind::PermissionDenied => ErrorCode::NotAuthorized,
        _ => ErrorCode::StorageUnavailable,
    }
}

pub(super) fn save(path: &Path, expected: &str, changed: &[u8]) -> Result<String, ErrorCode> {
    check_size(changed)?;
    let current = read_verified(path, expected)?;
    let parent = path.parent().ok_or(ErrorCode::InvalidInput)?;
    if current == changed {
        // 上次替换可能已成功但目录同步失败。重试时也要确认目录同步。
        sync_parent(parent)?;
        return Ok(expected.to_owned());
    }
    let original = fs::OpenOptions::new()
        .write(true)
        .open(path)
        .map_err(map_io)?;
    let metadata = original.metadata().map_err(map_io)?;
    #[cfg(unix)]
    {
        use std::{fs::TryLockError, os::unix::fs::MetadataExt};
        original.try_lock().map_err(|error| match error {
            TryLockError::WouldBlock => ErrorCode::FileInUse,
            TryLockError::Error(error) => map_io(error),
        })?;
        if metadata.nlink() > 1 {
            return Err(ErrorCode::FileInUse);
        }
    }
    let mut pending = NamedTempFile::new_in(parent).map_err(map_io)?;
    pending.write_all(changed).map_err(map_io)?;
    pending
        .as_file()
        .set_permissions(metadata.permissions())
        .map_err(map_io)?;
    #[cfg(target_os = "macos")]
    copy_macos_metadata(&original, pending.as_file())?;
    pending.as_file().sync_all().map_err(map_io)?;
    read_verified(path, expected)?;
    pending.persist(path).map_err(|error| map_io(error.error))?;
    sync_parent(parent)?;
    Ok(file_version(changed))
}

pub(super) enum CreateOutcome {
    Created,
    Exists,
}

pub(super) fn create(path: &Path, markdown: &[u8]) -> Result<CreateOutcome, ErrorCode> {
    check_size(markdown)?;
    let parent = path.parent().ok_or(ErrorCode::InvalidInput)?;
    let mut pending = NamedTempFile::new_in(parent).map_err(map_io)?;
    pending.write_all(markdown).map_err(map_io)?;
    pending.as_file().sync_all().map_err(map_io)?;
    match pending.persist_noclobber(path) {
        Ok(_) => {
            sync_parent(parent)?;
            Ok(CreateOutcome::Created)
        }
        Err(error) if error.error.kind() == io::ErrorKind::AlreadyExists => {
            Ok(CreateOutcome::Exists)
        }
        Err(error) => Err(map_io(error.error)),
    }
}

#[cfg(target_os = "macos")]
fn copy_macos_metadata(original: &File, replacement: &File) -> Result<(), ErrorCode> {
    use std::os::fd::AsRawFd;

    // 两个文件在调用期间均存活。只复制 ACL 和扩展属性，避免覆盖新内容和修改时间。
    let result = unsafe {
        libc::fcopyfile(
            original.as_raw_fd(),
            replacement.as_raw_fd(),
            std::ptr::null_mut(),
            libc::COPYFILE_ACL | libc::COPYFILE_XATTR,
        )
    };
    if result == 0 {
        return Ok(());
    }
    let error = io::Error::last_os_error();
    // 两个描述符在同一卷。卷不支持元数据时允许保存，权限拒绝时保留原文件的 ACL。
    if error.raw_os_error() == Some(libc::ENOTSUP) {
        Ok(())
    } else {
        Err(map_io(error))
    }
}

pub(super) fn sync_parent(parent: &Path) -> Result<(), ErrorCode> {
    #[cfg(unix)]
    File::open(parent)
        .and_then(|directory| directory.sync_all())
        .map_err(|_| ErrorCode::WriteUncertain)?;
    #[cfg(not(unix))]
    let _ = parent;
    Ok(())
}
