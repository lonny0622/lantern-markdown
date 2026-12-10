use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem, Submenu},
    AppHandle, Emitter, Manager, Wry,
};

use crate::{
    contracts::Locale,
    localization::{messages, LocaleState, NativeMessages},
};

const DOCUMENT_MENU: &str = "document-menu";
const EDIT_MENU: &str = "edit-menu";
const CLOSE_TAB: &str = "close-tab";
const OPEN_SETTINGS: &str = "open-settings";
#[cfg(target_os = "macos")]
const OPEN_ABOUT: &str = "open-about";

type MenuAction = (&'static str, &'static str, fn(&NativeMessages) -> &str);

const DOCUMENT_ACTIONS: &[MenuAction] = &[
    ("new-document", "CmdOrCtrl+N", |text| &text.new_document),
    ("open-file", "CmdOrCtrl+O", |text| &text.open_file),
    ("open-folder", "CmdOrCtrl+Shift+O", |text| &text.open_folder),
    ("save", "CmdOrCtrl+S", |text| &text.save),
    ("save-as", "CmdOrCtrl+Shift+S", |text| &text.save_as),
    ("toggle-mode", "CmdOrCtrl+Shift+M", |text| &text.toggle_mode),
    (CLOSE_TAB, "CmdOrCtrl+W", |text| &text.close_tab),
    (OPEN_SETTINGS, "CmdOrCtrl+,", |text| &text.settings),
];
const EDIT_ACTIONS: &[MenuAction] = &[
    ("undo", "CmdOrCtrl+Z", |text| &text.undo),
    ("redo", "CmdOrCtrl+Shift+Z", |text| &text.redo),
];

pub(super) fn build(app: &AppHandle<Wry>, locale: Locale) -> tauri::Result<Menu<Wry>> {
    let text = messages(locale);
    let document = Submenu::with_id(app, DOCUMENT_MENU, &text.document_menu, true)?;
    for &(id, shortcut, name) in DOCUMENT_ACTIONS {
        document.append(&MenuItem::with_id(
            app,
            id,
            name(text),
            true,
            Some(shortcut),
        )?)?;
    }
    #[cfg(not(target_os = "macos"))]
    document.append(&PredefinedMenuItem::quit(app, Some(&text.quit))?)?;

    let edit = Submenu::with_id(app, EDIT_MENU, &text.edit_menu, true)?;
    for &(id, shortcut, name) in EDIT_ACTIONS {
        edit.append(&MenuItem::with_id(
            app,
            id,
            name(text),
            true,
            Some(shortcut),
        )?)?;
    }
    edit.append_items(&[
        &PredefinedMenuItem::separator(app)?,
        &PredefinedMenuItem::cut(app, Some(&text.cut))?,
        &PredefinedMenuItem::copy(app, Some(&text.copy))?,
        &PredefinedMenuItem::paste(app, Some(&text.paste))?,
        &PredefinedMenuItem::select_all(app, Some(&text.select_all))?,
    ])?;
    let window = Submenu::with_id_and_items(
        app,
        tauri::menu::WINDOW_SUBMENU_ID,
        &text.window_menu,
        true,
        &[
            &PredefinedMenuItem::minimize(app, Some(&text.minimize))?,
            &PredefinedMenuItem::maximize(app, Some(&text.maximize))?,
            &MenuItem::with_id(
                app,
                "close-window",
                &text.close_window,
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
                    &MenuItem::with_id(app, OPEN_ABOUT, &text.about, true, None::<&str>)?,
                    &PredefinedMenuItem::services(app, Some(&text.services))?,
                    &PredefinedMenuItem::separator(app)?,
                    &PredefinedMenuItem::hide(app, Some(&text.hide))?,
                    &PredefinedMenuItem::hide_others(app, Some(&text.hide_others))?,
                    &PredefinedMenuItem::quit(app, Some(&text.quit))?,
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
    let text = messages(app.state::<LocaleState>().get());
    for (submenu_id, actions) in [(DOCUMENT_MENU, DOCUMENT_ACTIONS), (EDIT_MENU, EDIT_ACTIONS)] {
        let Some(item) = menu.get(submenu_id) else {
            continue;
        };
        let Some(submenu) = item.as_submenu() else {
            continue;
        };
        for &(id, _, _) in actions {
            let Some(item) = submenu.get(id) else {
                continue;
            };
            let Some(action) = item.as_menuitem() else {
                continue;
            };
            if id == CLOSE_TAB {
                let _ = action.set_text(if settings_focused {
                    &text.close_settings
                } else {
                    &text.close_tab
                });
            } else if id != OPEN_SETTINGS {
                let _ = action.set_enabled(!settings_focused);
            }
        }
    }
}

pub(super) fn dispatch(app: &AppHandle<Wry>, event: tauri::menu::MenuEvent) {
    let id = event.id().as_ref();
    #[cfg(target_os = "macos")]
    if id == OPEN_ABOUT {
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            let _ = super::settings::open_settings(app, super::settings::SettingsPage::About).await;
        });
        return;
    }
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
    } else if DOCUMENT_ACTIONS
        .iter()
        .chain(EDIT_ACTIONS)
        .any(|(action, _, _)| *action == id)
    {
        let _ = app.emit_to("main", "workspace-menu", id);
    }
}
