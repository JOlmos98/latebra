mod files;
mod themes;

use files::{ask_unsaved, open_note, save_note_as, write_note};
use themes::{load_themes, save_themes};
use tauri::menu::{Menu, MenuItem, Submenu};
use tauri::{Emitter, Manager};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .menu(|app| file_menu(app))
        .on_menu_event(|app, event| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.emit("menu-file", event.id().as_ref());
            }
        })
        .invoke_handler(tauri::generate_handler![
            open_note,
            write_note,
            save_note_as,
            ask_unsaved,
            load_themes,
            save_themes
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

/// File menu. Shortcuts match the buttons. Save As has none.
fn file_menu(app: &tauri::AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let new_note = MenuItem::with_id(app, "new", "New", true, Some("CmdOrCtrl+N"))?;
    let open = MenuItem::with_id(app, "open", "Open", true, Some("CmdOrCtrl+O"))?;
    let save = MenuItem::with_id(app, "save", "Save", true, Some("CmdOrCtrl+S"))?;
    let save_as = MenuItem::with_id(app, "save-as", "Save As", true, None::<&str>)?;
    let file = Submenu::with_items(
        app,
        "File",
        true,
        &[&new_note, &open, &save, &save_as],
    )?;
    Menu::with_items(app, &[&file])
}
