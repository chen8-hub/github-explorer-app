#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // target="_blank" 交由系统打开，仅允许能力清单中的 GitHub 链接。
        .plugin(tauri_plugin_opener::init())
        .run(tauri::generate_context!())
        .expect("error while running GitHub Explorer");
}
