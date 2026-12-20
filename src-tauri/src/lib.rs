mod files;
mod i18n;
mod pdf;
mod themes;

use files::{ask_unsaved, note_already_open, open_note, pick_save_note, write_note};
use pdf::{load_pdf, print_note, save_pdf};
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
            pick_save_note,
            note_already_open,
            ask_unsaved,
            load_themes,
            save_themes,
            load_pdf,
            save_pdf,
            print_note,
            set_language
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

/// Store the UI language and rebuild the native File menu.
#[tauri::command]
fn set_language(app: tauri::AppHandle, language: String) -> Result<(), String> {
    i18n::set_language(&language);
    let menu = file_menu(&app).map_err(|err| err.to_string())?;
    app.set_menu(menu).map_err(|err| err.to_string())?;
    Ok(())
}

/// File menu. Shortcuts match the buttons. Save As has none.
fn file_menu(app: &tauri::AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let new_note = MenuItem::with_id(app, "new", i18n::menu_new(), true, Some("CmdOrCtrl+N"))?;
    let open = MenuItem::with_id(app, "open", i18n::menu_open(), true, Some("CmdOrCtrl+O"))?;
    let save = MenuItem::with_id(app, "save", i18n::menu_save(), true, Some("CmdOrCtrl+S"))?;
    let save_as = MenuItem::with_id(app, "save-as", i18n::menu_save_as(), true, None::<&str>)?;
    let file = Submenu::with_items(app, i18n::menu_file(), true, &[&new_note, &open, &save, &save_as])?;
    Menu::with_items(app, &[&file])
}
