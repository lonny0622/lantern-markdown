use super::*;
use crate::contracts::workspace::{CheckpointTab, FolderTree, Mode, Position, VisualRecovery};

#[test]
fn restores_each_tab_and_folder_independently_after_reopening() {
    let temp = tempfile::tempdir().unwrap();
    let base = fs::canonicalize(temp.path()).unwrap();
    let config = base.join("profile");
    let root = base.join("notes");
    let other = base.join("other");
    let nested = root.join("nested");
    fs::create_dir_all(&nested).unwrap();
    fs::create_dir(&other).unwrap();
    let first = root.join("同名.md");
    let second = nested.join("同名.md");
    fs::write(&first, "first").unwrap();
    fs::write(&second, "second").unwrap();

    {
        let workspace = Workspace::new(config.clone()).unwrap();
        assert!(Workspace::new(config.clone()).is_err());
        let documents = Documents::default();
        let folders = Folders::default();
        let initial = workspace.restore(&documents, &folders).unwrap();
        let one = documents.open(&first).unwrap();
        let two = documents.open(&second).unwrap();
        let folder = folders.open(&root).unwrap();
        let sibling = folders.open(&other).unwrap();
        let checkpoint = || Checkpoint {
            generation: initial.generation,
            sequence: 2,
            active_tab_id: Some("two".into()),
            tabs: [("one", &one), ("two", &two)]
                .into_iter()
                .map(|(id, file)| CheckpointTab {
                    tab_id: id.into(),
                    file_id: Some(file.file_id.clone()),
                    title: "同名.md".into(),
                    mode: Some(Mode::Source),
                    position: Position {
                        offset: 7,
                        scroll_top: 23,
                    },
                    retain_draft: false,
                    draft: Some(Draft {
                        edit_revision: 6,
                        base_version: Some(file.version.clone()),
                        markdown: format!("草稿 {id}"),
                        visual_recovery: (id == "two").then(|| VisualRecovery {
                            editor_schema_version: 1,
                            document_json: r#"{"type":"doc","content":[{"type":"paragraph"}]}"#
                                .into(),
                            anchor: 1,
                            head: 1,
                        }),
                    }),
                })
                .collect(),
            folders: vec![
                FolderTree {
                    folder_id: folder.folder_id.clone(),
                    expanded: true,
                    expanded_directories: vec![vec!["nested".into()]],
                },
                FolderTree {
                    folder_id: sibling.folder_id.clone(),
                    expanded: false,
                    expanded_directories: vec![],
                },
            ],
            sidebars: Sidebars {
                file_tree: true,
                outline: false,
            },
        };
        assert_eq!(
            workspace
                .checkpoint(checkpoint(), &documents, &folders)
                .unwrap()
                .sequence,
            2
        );
        assert!(matches!(
            workspace.checkpoint(checkpoint(), &documents, &folders),
            Err(ErrorCode::StaleCheckpoint)
        ));
    }

    {
        let workspace = Workspace::new(config.clone()).unwrap();
        let documents = Documents::default();
        let folders = Folders::default();
        let reopened = workspace.restore(&documents, &folders).unwrap();
        assert_eq!(reopened.active_tab_id.as_deref(), Some("two"));
        assert_eq!(
            reopened
                .tabs
                .iter()
                .map(|tab| tab.tab_id.as_str())
                .collect::<Vec<_>>(),
            ["one", "two"]
        );
        assert_eq!(reopened.tabs[0].position.scroll_top, 23);
        assert_eq!(
            reopened.tabs[0].draft.as_ref().unwrap().markdown,
            "草稿 one"
        );
        assert_eq!(
            reopened.tabs[1].draft.as_ref().unwrap().markdown,
            "草稿 two"
        );
        assert!(reopened.sidebars.file_tree);
        assert_eq!(reopened.folders[0].expanded_directories, [vec!["nested"]]);
        assert!(reopened.folders[0].expanded);
        assert!(!reopened.folders[1].expanded);
        assert_eq!(
            folders.path(&reopened.folders[0].root.folder_id).unwrap(),
            root
        );
        assert_eq!(
            folders.path(&reopened.folders[1].root.folder_id).unwrap(),
            other
        );
    }

    fs::write(&first, "external edit").unwrap();
    fs::remove_dir_all(&nested).unwrap();
    let workspace = Workspace::new(config).unwrap();
    let reopened = workspace
        .restore(&Documents::default(), &Folders::default())
        .unwrap();
    let detached = reopened
        .tabs
        .iter()
        .filter(|tab| tab.file_id.is_none())
        .collect::<Vec<_>>();
    assert_eq!(detached.len(), 2);
    assert_eq!(detached[0].draft.as_ref().unwrap().markdown, "草稿 one");
    let detached_visual = detached[1].draft.as_ref().unwrap();
    assert_eq!(detached_visual.markdown, "草稿 two");
    assert_eq!(
        detached_visual
            .visual_recovery
            .as_ref()
            .unwrap()
            .editor_schema_version,
        1
    );
    assert_eq!(reopened.active_tab_id.as_deref(), Some("recovered-two"));
    assert_eq!(
        reopened.tabs[1].file.as_ref().unwrap().markdown,
        "external edit"
    );
    assert!(matches!(reopened.tabs[3].issue, Some(ErrorCode::NotFound)));
}

#[test]
fn missing_root_does_not_block_documents_outside_it() {
    let temp = tempfile::tempdir().unwrap();
    let base = fs::canonicalize(temp.path()).unwrap();
    let root = base.join("root");
    fs::create_dir(&root).unwrap();
    let file = base.join("unrelated.md");
    fs::write(&file, "still readable").unwrap();
    let workspace = Workspace::new(base.join("profile")).unwrap();
    let documents = Documents::default();
    let folders = Folders::default();
    let initial = workspace.restore(&documents, &folders).unwrap();
    let file = documents.open(&file).unwrap();
    let folder = folders.open(&root).unwrap();
    workspace
        .checkpoint(
            Checkpoint {
                generation: initial.generation,
                sequence: 1,
                active_tab_id: Some("tab".into()),
                tabs: vec![CheckpointTab {
                    tab_id: "tab".into(),
                    file_id: Some(file.file_id),
                    title: "unrelated.md".into(),
                    mode: None,
                    position: Position::default(),
                    retain_draft: false,
                    draft: None,
                }],
                folders: vec![FolderTree {
                    folder_id: folder.folder_id,
                    expanded: true,
                    expanded_directories: vec![],
                }],
                sidebars: Sidebars::default(),
            },
            &documents,
            &folders,
        )
        .unwrap();
    fs::remove_dir(&root).unwrap();
    let restored = workspace
        .restore(&Documents::default(), &Folders::default())
        .unwrap();
    assert!(matches!(
        restored.folders[0].issue,
        Some(ErrorCode::NotFound)
    ));
    assert_eq!(
        restored.tabs[0].file.as_ref().unwrap().markdown,
        "still readable"
    );
}

#[test]
fn recovery_tabs_do_not_exhaust_the_file_checkpoint_limit() {
    let temp = tempfile::tempdir().unwrap();
    let base = fs::canonicalize(temp.path()).unwrap();
    let config = base.join("profile");
    let workspace = Workspace::new(config).unwrap();
    let documents = Documents::default();
    let folders = Folders::default();
    let initial = workspace.restore(&documents, &folders).unwrap();
    let file_tabs = (0..MAX_FILE_TABS).map(|index| {
        let title = format!("file-{index}.md");
        let file_id = documents.authorize_path(base.join(&title)).unwrap();
        CheckpointTab {
            tab_id: format!("tab-{index}"),
            file_id: Some(file_id),
            title,
            mode: None,
            position: Position::default(),
            retain_draft: false,
            draft: None,
        }
    });
    let recovered = CheckpointTab {
        tab_id: "recovered".into(),
        file_id: None,
        title: "恢复草稿".into(),
        mode: Some(Mode::Visual),
        position: Position::default(),
        retain_draft: false,
        draft: Some(Draft {
            edit_revision: 1,
            base_version: None,
            markdown: "草稿".into(),
            visual_recovery: None,
        }),
    };
    let checkpoint = Checkpoint {
        generation: initial.generation,
        sequence: 1,
        active_tab_id: Some("recovered".into()),
        tabs: file_tabs.chain([recovered]).collect(),
        folders: vec![],
        sidebars: Sidebars::default(),
    };
    workspace
        .checkpoint(checkpoint, &documents, &folders)
        .unwrap();
    let restored = workspace.restore(&documents, &folders).unwrap();
    let active = restored
        .tabs
        .iter()
        .find(|tab| tab.tab_id == "recovered")
        .unwrap();
    assert_eq!(active.draft.as_ref().unwrap().markdown, "草稿");
}

#[test]
fn oversized_draft_keeps_previous_revision_without_blocking_other_tabs() {
    let temp = tempfile::tempdir().unwrap();
    let workspace = Workspace::new(temp.path().to_path_buf()).unwrap();
    let documents = Documents::default();
    let folders = Folders::default();
    let initial = workspace.restore(&documents, &folders).unwrap();
    let tab = |id: &str, revision, text: String| CheckpointTab {
        tab_id: id.into(),
        title: id.into(),
        file_id: None,
        mode: Some(Mode::Source),
        position: Position::default(),
        draft: Some(Draft {
            edit_revision: revision,
            base_version: None,
            markdown: text,
            visual_recovery: None,
        }),
        retain_draft: false,
    };
    let write = |sequence, tabs| {
        workspace
            .checkpoint(
                Checkpoint {
                    generation: initial.generation,
                    sequence,
                    tabs,
                    active_tab_id: Some("other".into()),
                    folders: vec![],
                    sidebars: Sidebars::default(),
                },
                &documents,
                &folders,
            )
            .unwrap()
    };
    let first = write(
        1,
        vec![
            tab("large", 1, "previous".into()),
            tab("other", 1, "first".into()),
        ],
    );
    assert!(first.draft_failures.is_empty());

    let oversized = tab("large", 2, "x".repeat(8 * 1024 * 1024 + 1));
    let next = write(2, vec![oversized, tab("other", 2, "newest".into())]);
    assert_eq!(next.sequence, 2);
    assert_eq!(next.draft_failures.len(), 1);
    assert_eq!(next.draft_failures[0].tab_id, "large");

    let keep = |id| CheckpointTab {
        retain_draft: true,
        draft: None,
        ..tab(id, 0, String::new())
    };
    assert!(write(3, vec![keep("large"), keep("other")])
        .draft_failures
        .is_empty());

    let restored = workspace.restore(&documents, &folders).unwrap();
    assert_eq!(
        restored.tabs[0].draft.as_ref().unwrap().markdown,
        "previous"
    );
    assert_eq!(restored.tabs[1].draft.as_ref().unwrap().markdown, "newest");
}

#[test]
fn unreadable_draft_keeps_its_manifest_reference_across_checkpoints() {
    let directory = tempfile::tempdir().unwrap();
    let workspace = Workspace::new(directory.path().to_path_buf()).unwrap();
    let documents = Documents::default();
    let folders = Folders::default();
    let checkpoint = |generation, draft| Checkpoint {
        generation,
        sequence: 1,
        active_tab_id: Some("draft".into()),
        tabs: vec![CheckpointTab {
            tab_id: "draft".into(),
            title: "草稿".into(),
            file_id: None,
            mode: None,
            position: Position::default(),
            draft,
            retain_draft: false,
        }],
        folders: vec![],
        sidebars: Sidebars::default(),
    };
    let first = workspace.restore(&documents, &folders).unwrap();
    let draft = Draft {
        edit_revision: 1,
        base_version: None,
        markdown: "original".into(),
        visual_recovery: None,
    };
    workspace
        .checkpoint(
            checkpoint(first.generation, Some(draft)),
            &documents,
            &folders,
        )
        .unwrap();
    let manifest = storage::read_manifest(directory.path()).unwrap().unwrap();
    let key = manifest.tabs[0].draft.as_ref().unwrap();
    let draft_path = directory.path().join("drafts").join(format!("{key}.json"));
    fs::write(&draft_path, "damaged").unwrap();

    for _ in 0..2 {
        let restored = workspace.restore(&documents, &folders).unwrap();
        assert!(restored.tabs[0].draft.is_none());
        workspace
            .checkpoint(checkpoint(restored.generation, None), &documents, &folders)
            .unwrap();
        let current = storage::read_manifest(directory.path()).unwrap().unwrap();
        assert_eq!(current.tabs[0].draft.as_ref(), Some(key));
        assert_eq!(fs::read(&draft_path).unwrap(), b"damaged");
    }
}

#[test]
fn restores_a_legacy_single_folder_as_an_expanded_root() {
    let temp = tempfile::tempdir().unwrap();
    let root = fs::canonicalize(temp.path()).unwrap();
    let manifest = serde_json::json!({
        "schemaVersion": 1,
        "sequence": 9,
        "tabs": [],
        "folderTree": { "path": root, "expandedDirectories": [["guide"]] },
        "sidebars": { "fileTree": true, "outline": false }
    });
    fs::write(root.join("workspace.json"), manifest.to_string()).unwrap();
    let workspace = Workspace::new(root).unwrap();
    let restored = workspace
        .restore(&Documents::default(), &Folders::default())
        .unwrap();
    assert_eq!(restored.folders.len(), 1);
    assert!(restored.folders[0].expanded);
    assert_eq!(restored.folders[0].expanded_directories, [vec!["guide"]]);
    assert!(restored.folders[0].issue.is_none());
}
