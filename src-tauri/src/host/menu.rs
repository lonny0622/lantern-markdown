use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem, Submenu},
    AppHandle, Emitter, Manager, Wry,
};

const ACTIONS: &[(&str, &str, &str)] = &[
    ("new-document", "新建文档", "CmdOrCtrl+N"),
    ("open-file", "打开文件…", "CmdOrCtrl+O"),
    ("open-folder", "打开文件夹…", "CmdOrCtrl+Shift+O"),
    ("save", "保存", "CmdOrCtrl+S"),
    ("save-as", "另存为…", "CmdOrCtrl+Shift+S"),
    ("toggle-mode", "切换可视编辑与源码", "CmdOrCtrl+Shift+M"),
    ("close-tab", "关闭标签", "CmdOrCtrl+W"),
];
const HISTORY_ACTIONS: &[(&str, &str, &str)] = &[
    ("undo", "撤销", "CmdOrCtrl+Z"),
    ("redo", "重做", "CmdOrCtrl+Shift+Z"),
];

pub(super) fn build(app: &AppHandle<Wry>) -> tauri::Result<Menu<Wry>> {
    let document = Submenu::new(app, "文档", true)?;
    for &(id, name, shortcut) in ACTIONS {
        document.append(&MenuItem::with_id(app, id, name, true, Some(shortcut))?)?;
    }
    #[cfg(not(target_os = "macos"))]
    document.append(&PredefinedMenuItem::quit(app, None)?)?;

    let edit = Submenu::new(app, "编辑", true)?;
    for &(id, name, shortcut) in HISTORY_ACTIONS {
        edit.append(&MenuItem::with_id(app, id, name, true, Some(shortcut))?)?;
    }
    edit.append_items(&[
        &PredefinedMenuItem::separator(app)?,
        &PredefinedMenuItem::cut(app, None)?,
        &PredefinedMenuItem::copy(app, None)?,
        &PredefinedMenuItem::paste(app, None)?,
        &PredefinedMenuItem::select_all(app, None)?,
    ])?;
    let window = Submenu::with_id_and_items(
        app,
        tauri::menu::WINDOW_SUBMENU_ID,
        "窗口",
        true,
        &[
            &PredefinedMenuItem::minimize(app, None)?,
            &PredefinedMenuItem::maximize(app, None)?,
            &MenuItem::with_id(
                app,
                "close-window",
                "关闭窗口",
                true,
                Some("CmdOrCtrl+Shift+W"),
            )?,
        ],
    )?;
    Menu::with_items(
        app,
        &[
            #[cfg(target_os = "macos")]
            &Submenu::with_items(
                app,
                app.package_info().name.clone(),
                true,
                &[
                    &PredefinedMenuItem::about(app, None, None)?,
                    &PredefinedMenuItem::services(app, None)?,
                    &PredefinedMenuItem::separator(app)?,
                    &PredefinedMenuItem::hide(app, None)?,
                    &PredefinedMenuItem::hide_others(app, None)?,
                    &PredefinedMenuItem::quit(app, None)?,
                ],
            )?,
            &document,
            &edit,
            &window,
        ],
    )
}

pub(super) fn dispatch(app: &AppHandle<Wry>, event: tauri::menu::MenuEvent) {
    let id = event.id().as_ref();
    if id == "close-window" {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.close();
        }
    } else if ACTIONS
        .iter()
        .chain(HISTORY_ACTIONS)
        .any(|(action, _, _)| *action == id)
    {
        let _ = app.emit_to("main", "workspace-menu", id);
    }
}
