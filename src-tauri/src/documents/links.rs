use std::{
    fs,
    path::{Component, Path, PathBuf},
    process::Command,
};

use url::Url;

use super::{is_markdown, map_io};
use crate::contracts::ErrorCode;

pub(crate) fn resolve_document_link(
    source: &Path,
    relative: &str,
    workspace_root: Option<&Path>,
) -> Result<PathBuf, ErrorCode> {
    if relative.is_empty() || relative.contains(['\\', '\0', ':']) {
        return Err(ErrorCode::InvalidInput);
    }
    let directory = source.parent().ok_or(ErrorCode::InvalidInput)?;
    let root = workspace_root
        .filter(|root| source.starts_with(root))
        .unwrap_or(directory);
    if fs::canonicalize(source).map_err(map_io)? != source {
        return Err(ErrorCode::NotAuthorized);
    }

    let mut target = directory.to_path_buf();
    for component in Path::new(relative).components() {
        match component {
            Component::Normal(part) => target.push(part),
            Component::CurDir => {}
            Component::ParentDir if target != root => {
                target.pop();
            }
            Component::ParentDir => return Err(ErrorCode::NotAuthorized),
            _ => return Err(ErrorCode::InvalidInput),
        }
    }
    if !is_markdown(&target) {
        return Err(ErrorCode::InvalidInput);
    }
    // 正文链接沿用目录树授权范围。规范路径不一致时拒绝符号链接和目录联接。
    if !target.starts_with(root) || fs::canonicalize(&target).map_err(map_io)? != target {
        return Err(ErrorCode::NotAuthorized);
    }
    Ok(target)
}

pub(crate) fn open_web_link(raw: &str) -> Result<(), ErrorCode> {
    let target = Url::parse(raw).map_err(|_| ErrorCode::InvalidInput)?;
    if !matches!(target.scheme(), "http" | "https")
        || target.host().is_none()
        || !target.username().is_empty()
        || target.password().is_some()
    {
        return Err(ErrorCode::InvalidInput);
    }

    #[cfg(target_os = "macos")]
    let program = "/usr/bin/open";
    #[cfg(target_os = "windows")]
    let program = "explorer.exe";
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    let program = "xdg-open";

    let mut child = Command::new(program)
        .arg(target.as_str())
        .spawn()
        .map_err(map_io)?;
    // 浏览器可能长期运行。系统打开命令的回收不阻塞编辑器。
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn local_links_support_siblings_and_shared_roots_without_escaping() {
        let temp = tempfile::tempdir().unwrap();
        let root = fs::canonicalize(temp.path()).unwrap();
        let nested = root.join("notes");
        fs::create_dir(&nested).unwrap();
        let source = nested.join("source.md");
        let sibling = nested.join("含 空格.md");
        let guide = root.join("guide.md");
        for file in [&source, &sibling, &guide] {
            fs::write(file, "# Sample\n").unwrap();
        }
        assert_eq!(
            resolve_document_link(&source, "含 空格.md", None).unwrap(),
            sibling
        );
        assert_eq!(
            resolve_document_link(&source, "../guide.md", Some(&root)).unwrap(),
            guide
        );
        assert!(matches!(
            resolve_document_link(&source, "../guide.md", None),
            Err(ErrorCode::NotAuthorized)
        ));
        assert!(matches!(
            resolve_document_link(&source, "../../private.md", Some(&root)),
            Err(ErrorCode::NotAuthorized)
        ));
    }

    #[test]
    fn external_links_reject_non_web_schemes_and_user_information() {
        for link in [
            "file:///private/sample.md",
            "javascript:void(0)",
            "https://name@site.example",
        ] {
            assert!(matches!(open_web_link(link), Err(ErrorCode::InvalidInput)));
        }
    }
}
