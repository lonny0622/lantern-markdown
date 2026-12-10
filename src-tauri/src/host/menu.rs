use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem, Submenu},
    AppHandle, Emitter, Manager, Wry,
};

const DOCUMENT_MENU: &str = "document-menu";
const EDIT_MENU: &str = "edit-menu";
const CLOSE_TAB: &str = "close-tab";
const OPEN_SETTINGS: &str = "open-settings";

const ACTIONS: &[(&str, &str, &str)] = &[
    ("new-document", "新建文档", "CmdOrCtrl+N"),
    ("open-file", "打开文件…", "CmdOrCtrl+O"),
    ("open-folder", "打开文件夹…", "CmdOrCtrl+Shift+O"),
    ("save", "保存", "CmdOrCtrl+S"),
    ("save-as", "另存为…", "CmdOrCtrl+Shift+S"),
    ("toggle-mode", "切换可视编辑与源码", "CmdOrCtrl+Shift+M"),
    (CLOSE_TAB, "关闭标签", "CmdOrCtrl+W"),
    (OPEN_SETTINGS, "设置…", "CmdOrCtrl+,"),
];
const HISTORY_ACTIONS: &[(&str, &str, &str)] = &[
    ("undo", "撤销", "CmdOrCtrl+Z"),
    ("redo", "重做", "CmdOrCtrl+Shift+Z"),
];

pub(super) fn build(app: &AppHandle<Wry>) -> tauri::Result<Menu<Wry>> {
    let document = Submenu::with_id(app, DOCUMENT_MENU, "文档", true)?;
    for &(id, name, shortcut) in ACTIONS {
        document.append(&MenuItem::with_id(app, id, name, true, Some(shortcut))?)?;
    }
    #[cfg(not(target_os = "macos"))]
    document.append(&PredefinedMenuItem::quit(app, None)?)?;

    let edit = Submenu::with_id(app, EDIT_MENU, "编辑", true)?;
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

pub(super) fn update_window_actions(app: &AppHandle<Wry>, settings_focused: bool) {
    let Some(menu) = app.menu() else { return };
    for (submenu_id, actions) in [(DOCUMENT_MENU, ACTIONS), (EDIT_MENU, HISTORY_ACTIONS)] {
        let Some(item) = menu.get(submenu_id) else {
            continue;
        };
        let Some(submenu) = item.as_submenu() else {
            continue;
        };
        for &(id, label, _) in actions {
            let Some(item) = submenu.get(id) else {
                continue;
            };
            let Some(action) = item.as_menuitem() else {
                continue;
            };
            if id == CLOSE_TAB {
                let _ = action.set_text(if settings_focused {
                    "关闭设置窗口"
                } else {
                    label
                });
            } else if id != OPEN_SETTINGS {
                let _ = action.set_enabled(!settings_focused);
            }
        }
    }
}

pub(super) fn dispatch(app: &AppHandle<Wry>, event: tauri::menu::MenuEvent) {
    let id = event.id().as_ref();
    if let Some(window) = app
        .get_webview_window(super::settings::LABEL)
        .filter(|window| window.is_focused().unwrap_or(false))
    {
        if matches!(id, "close-window" | CLOSE_TAB) {
            let _ = window.close();
        }
        return;
    }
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
