mod commands;
mod contracts;
mod host;
mod preferences;

pub fn run() -> tauri::Result<()> {
    host::run()
}
