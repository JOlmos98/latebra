mod files;
mod i18n;
mod pdf;
mod settings;
mod themes;

use files::{
    ask_unsaved, create_example_note, existing_paths, note_already_open, open_katex_guide,
    open_note, pick_save_note, read_dropped_note, read_note, write_note,
};
use pdf::{load_pdf, print_note, save_pdf};
use settings::{load_settings, save_settings};
use themes::{load_themes, save_themes};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            open_note,
            write_note,
            pick_save_note,
            note_already_open,
            ask_unsaved,
            read_note,
            read_dropped_note,
            existing_paths,
            create_example_note,
            open_katex_guide,
            load_themes,
            save_themes,
            load_pdf,
            save_pdf,
            print_note,
            load_settings,
            save_settings,
            set_language
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

/// Store the UI language for the native dialogs.
#[tauri::command]
fn set_language(language: String) {
    i18n::set_language(&language);
}
