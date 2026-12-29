mod files;
mod i18n;
mod open_args;
mod pdf;
mod settings;
mod themes;

use files::{
    ask_unsaved, create_example_note, existing_paths, note_already_open, open_katex_guide,
    open_note, pick_save_note, read_dropped_note, read_note, write_note,
};
use open_args::{take_opened_paths, PendingOpenPaths};
use pdf::{load_pdf, print_note, save_pdf};
use settings::{load_settings, save_settings};
use tauri::{Emitter, Manager};
use themes::{load_themes, save_themes};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
            open_second_instance(app, args, cwd);
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(PendingOpenPaths::new())
        .setup(|app| {
            remember_startup_paths(app.handle());
            Ok(())
        })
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
            set_language,
            take_opened_paths
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

/// Store the UI language for the native dialogs.
#[tauri::command]
fn set_language(language: String) {
    i18n::set_language(&language);
}

/// Queue notes from the first process argv. The window takes them when settings are ready.
fn remember_startup_paths(app: &tauri::AppHandle) {
    let cwd = current_dir_text();
    let args: Vec<String> = std::env::args().collect();
    let notes = open_args::note_paths_from_args(&args, &cwd);
    queue_opened_paths(app, notes);
}

/// A second launch hands its argv here, then this window comes forward.
fn open_second_instance(app: &tauri::AppHandle, args: Vec<String>, cwd: String) {
    let notes = open_args::note_paths_from_args(&args, &cwd);
    queue_opened_paths(app, notes);
    focus_main_window(app);
    let _ = app.emit("opened-paths", ());
}

/// Keep note paths until the window asks for them.
fn queue_opened_paths(app: &tauri::AppHandle, notes: Vec<String>) {
    if let Some(pending) = app.try_state::<PendingOpenPaths>() {
        open_args::push_pending(&pending, notes);
    }
}

/// Restore and focus the Latebra window after a second launch.
fn focus_main_window(app: &tauri::AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_focus();
}

/// Working directory of this process, or empty when it cannot be read.
fn current_dir_text() -> String {
    match std::env::current_dir() {
        Ok(path) => path.to_string_lossy().into_owned(),
        Err(_) => String::new(),
    }
}
