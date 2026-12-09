mod commands;
mod contracts;
mod documents;
mod host;
mod preferences;

pub fn run() -> tauri::Result<()> {
    host::run()
}
