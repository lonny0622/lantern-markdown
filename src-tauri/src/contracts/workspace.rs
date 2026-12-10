use serde::{Deserialize, Serialize};

use super::{DesktopError, ErrorCode, FileSnapshot};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct OpenFailure {
    pub display_path: String,
    pub error: DesktopError,
}

#[derive(Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct OpenBatch {
    pub files: Vec<FileSnapshot>,
    pub failures: Vec<OpenFailure>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct FolderRoot {
    pub folder_id: String,
    pub name: String,
    pub display_path: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct FolderEntry {
    pub name: String,
    pub display_path: String,
    pub path: Vec<String>,
    pub directory: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct FolderInput {
    pub folder_id: String,
    pub path: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct FolderSearchHit {
    pub folder_id: String,
    pub entry: FolderEntry,
}

#[derive(Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct FolderSearchResult {
    pub hits: Vec<FolderSearchHit>,
    pub truncated: bool,
    pub skipped: usize,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct RecentFile {
    pub id: String,
    pub name: String,
    pub display_path: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SaveAsInput {
    pub suggested_name: String,
    pub open_file_ids: Vec<String>,
    pub markdown: String,
    pub edit_revision: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SaveAsResult {
    pub file: FileSnapshot,
    pub edit_revision: u64,
}

#[derive(Serialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub(crate) enum SaveAsOutcome {
    Saved { receipt: SaveAsResult },
    Replace { token: u64, target: FileSnapshot },
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ReplaceFileInput {
    pub token: u64,
    pub markdown: String,
    pub edit_revision: u64,
}

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Mode {
    Visual,
    Source,
}

#[derive(Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Position {
    pub offset: usize,
    pub scroll_top: u32,
}

#[derive(Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Sidebars {
    pub file_tree: bool,
    pub outline: bool,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct VisualRecovery {
    pub editor_schema_version: u32,
    pub document_json: String,
    pub anchor: usize,
    pub head: usize,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Draft {
    pub edit_revision: u64,
    pub base_version: Option<String>,
    pub markdown: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub visual_recovery: Option<VisualRecovery>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct CheckpointTab {
    pub tab_id: String,
    pub file_id: Option<String>,
    pub title: String,
    pub mode: Option<Mode>,
    pub position: Position,
    pub draft: Option<Draft>,
    #[serde(default)]
    pub retain_draft: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct FolderTree {
    pub folder_id: String,
    pub expanded: bool,
    pub expanded_directories: Vec<Vec<String>>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Checkpoint {
    pub generation: u64,
    pub sequence: u64,
    pub active_tab_id: Option<String>,
    pub tabs: Vec<CheckpointTab>,
    pub folders: Vec<FolderTree>,
    pub sidebars: Sidebars,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct RestoredTab {
    pub tab_id: String,
    pub title: String,
    pub file_id: Option<String>,
    pub file: Option<FileSnapshot>,
    pub mode: Option<Mode>,
    pub position: Position,
    pub draft: Option<Draft>,
    pub issue: Option<ErrorCode>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct RestoredFolder {
    pub root: FolderRoot,
    pub expanded: bool,
    pub expanded_directories: Vec<Vec<String>>,
    pub issue: Option<ErrorCode>,
}

#[derive(Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct OpenedFolders {
    pub folders: Vec<FolderRoot>,
    pub failures: Vec<OpenFailure>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Restoration {
    pub generation: u64,
    pub active_tab_id: Option<String>,
    pub tabs: Vec<RestoredTab>,
    pub folders: Vec<RestoredFolder>,
    pub sidebars: Sidebars,
    pub issues: Vec<ErrorCode>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DraftFailure {
    pub tab_id: String,
    pub code: ErrorCode,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct CheckpointReceipt {
    pub sequence: u64,
    pub draft_failures: Vec<DraftFailure>,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::contracts::SaveFileResult;
    use serde_json::{from_str, to_value, Value};

    fn file() -> FileSnapshot {
        FileSnapshot {
            file_id: "1".into(),
            display_path: "/workspace/说明.md".into(),
            markdown: "# 原文\n".into(),
            version: "digest".into(),
        }
    }

    #[test]
    fn shared_workspace_responses_match_the_frontend_contract() {
        let fixture: Value =
            from_str(include_str!("../../../tests/fixtures/workspace-ipc.json")).unwrap();
        let batch = OpenBatch {
            files: vec![file()],
            failures: vec![OpenFailure {
                display_path: "/workspace/旧文件.md".into(),
                error: DesktopError::new(ErrorCode::NotFound),
            }],
        };
        let restored = Restoration {
            generation: 3,
            active_tab_id: Some("only".into()),
            tabs: vec![RestoredTab {
                tab_id: "only".into(),
                title: "说明.md".into(),
                file_id: Some("1".into()),
                file: Some(file()),
                mode: Some(Mode::Visual),
                position: Position {
                    offset: 4,
                    scroll_top: 15,
                },
                draft: Some(Draft {
                    edit_revision: 7,
                    base_version: Some("digest".into()),
                    markdown: "# 原文\n".into(),
                    visual_recovery: Some(VisualRecovery {
                        editor_schema_version: 1,
                        document_json: r#"{"type":"doc","content":[{"type":"paragraph"}]}"#.into(),
                        anchor: 1,
                        head: 1,
                    }),
                }),
                issue: None,
            }],
            folders: vec![RestoredFolder {
                root: FolderRoot {
                    folder_id: "2".into(),
                    name: "workspace".into(),
                    display_path: "/workspace".into(),
                },
                expanded_directories: vec![vec!["guide".into()]],
                expanded: false,
                issue: Some(ErrorCode::NotAuthorized),
            }],
            sidebars: Sidebars {
                file_tree: true,
                outline: false,
            },
            issues: vec![ErrorCode::RecoveryIncompatible],
        };
        assert_eq!(to_value(batch).unwrap(), fixture["openBatch"]);
        assert_eq!(to_value(restored).unwrap(), fixture["restoration"]);
        assert_eq!(
            to_value(SaveFileResult {
                version: "saved".into(),
                edit_revision: 7
            })
            .unwrap(),
            fixture["saveReceipt"]
        );
        assert_eq!(
            to_value(CheckpointReceipt {
                sequence: 11,
                draft_failures: vec![DraftFailure {
                    tab_id: "only".into(),
                    code: ErrorCode::InvalidInput
                }],
            })
            .unwrap(),
            fixture["checkpointReceipt"]
        );
        assert_eq!(
            to_value(DesktopError::new(ErrorCode::FileConflict)).unwrap(),
            fixture["conflict"]
        );
    }
}
