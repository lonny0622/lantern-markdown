#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    if let Err(error) = lantern_markdown::run() {
        eprintln!("启动 Lantern 失败: {error}");
        std::process::exit(1);
    }
}
