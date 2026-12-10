mod commands;
mod contracts;
mod documents;
mod folders;
mod host;
mod localization;
mod preferences;
mod translation;
mod workspace;

pub fn run() -> tauri::Result<()> {
    host::run()
}
