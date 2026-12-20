use std::path::{Path, PathBuf};

use crate::i18n;
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::{
    DialogExt, FileDialogBuilder, MessageDialogButtons, MessageDialogResult,
};

/** A note read from disk. `path` is what later saves write back to. */
#[derive(serde::Serialize)]
pub struct OpenedNote {
    pub path: String,
    pub text: String,
}

/// Pick a Markdown file and read it as UTF-8.
/// Cancel returns `None`. A bad file shows an error and fails, so the open note stays.
/// The dialog runs off the window thread, or the window would wait on itself.
#[tauri::command]
pub async fn open_note(app: AppHandle) -> Result<Option<OpenedNote>, String> {
    run_dialog(move || open_note_sync(app)).await?
}

fn open_note_sync(app: AppHandle) -> Result<Option<OpenedNote>, String> {
    let picked = pick_open_path(&app);
    let Some(path) = picked else {
        return Ok(None);
    };
    let text = match read_utf8(&path) {
        Ok(text) => text,
        Err(message) => {
            show_error(&app, &message);
            return Err(message);
        }
    };
    let path = path_text(&path)?;
    Ok(Some(OpenedNote { path, text }))
}

/// Write UTF-8 to `path`, replacing it only after the new bytes are on disk.
#[tauri::command]
pub async fn write_note(app: AppHandle, path: String, text: String) -> Result<(), String> {
    run_dialog(move || write_note_sync(app, path, text)).await?
}

fn write_note_sync(app: AppHandle, path: String, text: String) -> Result<(), String> {
    write_or_warn(&app, Path::new(&path), &text)
}

/// Ask where to save. Cancel returns `None`. The file is not written yet.
#[tauri::command]
pub async fn pick_save_note(app: AppHandle, suggested_name: String) -> Result<Option<String>, String> {
    run_dialog(move || pick_save_note_sync(app, suggested_name)).await?
}

fn pick_save_note_sync(app: AppHandle, suggested_name: String) -> Result<Option<String>, String> {
    let Some(path) = pick_save_path(&app, &suggested_name) else {
        return Ok(None);
    };
    Ok(Some(path_text(&path)?))
}

/// Tell the person this path is already open in another tab. The file is not written.
#[tauri::command]
pub async fn note_already_open(app: AppHandle) -> Result<(), String> {
    run_dialog(move || {
        show_error(&app, &i18n::already_open());
    })
    .await
}

/// Yes saves, No discards, Cancel stays. The buttons are the system's own.
#[tauri::command]
pub async fn ask_unsaved(app: AppHandle, name: String) -> String {
    run_dialog(move || ask_unsaved_sync(app, name))
        .await
        .unwrap_or_else(|_| "cancel".to_string())
}

fn ask_unsaved_sync(app: AppHandle, name: String) -> String {
    let message = i18n::save_changes(&name);
    let mut ask = app
        .dialog()
        .message(message)
        .title("Latebra")
        .buttons(MessageDialogButtons::YesNoCancel);
    if let Some(window) = app.get_webview_window("main") {
        ask = ask.parent(&window);
    }
    let answer = ask.blocking_show_with_result();
    match answer {
        MessageDialogResult::Yes => "save",
        MessageDialogResult::No => "discard",
        MessageDialogResult::Ok | MessageDialogResult::Cancel | MessageDialogResult::Custom(_) => {
            "cancel"
        }
    }
    .to_string()
}

fn pick_open_path(app: &AppHandle) -> Option<PathBuf> {
    let picked = file_dialog(app)
        .add_filter(i18n::markdown_filter(), &["md", "markdown", "txt"])
        .add_filter(i18n::all_files(), &["*"])
        .set_title(i18n::open_title())
        .blocking_pick_file()?;
    picked.into_path().ok()
}

fn pick_save_path(app: &AppHandle, suggested_name: &str) -> Option<PathBuf> {
    let picked = file_dialog(app)
        .add_filter(i18n::markdown_filter(), &["md", "markdown", "txt"])
        .add_filter(i18n::all_files(), &["*"])
        .set_file_name(suggested_name)
        .set_title(i18n::save_title())
        .blocking_save_file()?;
    picked.into_path().ok()
}

/// File dialog tied to the Latebra window when that window exists.
fn file_dialog(app: &AppHandle) -> FileDialogBuilder<tauri::Wry> {
    let dialog = app.dialog().file();
    let Some(window) = app.get_webview_window("main") else {
        return dialog;
    };
    dialog.set_parent(&window)
}

fn write_or_warn(app: &AppHandle, path: &Path, text: &str) -> Result<(), String> {
    match write_text(path, text) {
        Ok(()) => Ok(()),
        Err(message) => {
            show_error(app, &message);
            Err(message)
        }
    }
}

/// Write beside the target, then rename over it, so a crash does not leave a half file.
fn write_text(path: &Path, text: &str) -> Result<(), String> {
    let temp_path = temp_beside(path);
    if let Err(err) = std::fs::write(&temp_path, text) {
        return Err(i18n::could_not_save(&err));
    }
    if let Err(err) = std::fs::rename(&temp_path, path) {
        let _ = std::fs::remove_file(&temp_path);
        return Err(i18n::could_not_save(&err));
    }
    Ok(())
}

fn temp_beside(path: &Path) -> PathBuf {
    let mut name = path
        .file_name()
        .unwrap_or_default()
        .to_os_string();
    name.push(".latebra-tmp");
    path.with_file_name(name)
}

fn read_utf8(path: &Path) -> Result<String, String> {
    match std::fs::read_to_string(path) {
        Ok(text) => Ok(text),
        Err(err) if err.kind() == std::io::ErrorKind::InvalidData => {
            Err(i18n::not_utf8())
        }
        Err(err) => Err(i18n::could_not_open(&err)),
    }
}

fn path_text(path: &Path) -> Result<String, String> {
    path.to_str()
        .map(str::to_string)
        .ok_or_else(i18n::bad_path)
}

/// Run a dialog away from the window thread. A blocking dialog on that thread never appears.
async fn run_dialog<T: Send + 'static>(
    work: impl FnOnce() -> T + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|_| i18n::dialog_failed())
}

fn show_error(app: &AppHandle, message: &str) {
    let mut notice = app.dialog().message(message).title("Latebra");
    if let Some(window) = app.get_webview_window("main") {
        notice = notice.parent(&window);
    }
    notice.blocking_show();
}

#[cfg(test)]
mod tests {
    use super::{temp_beside, write_text};

    #[test]
    fn write_replaces_the_file_and_removes_the_temp() {
        let path = std::env::temp_dir().join(format!("latebra-test-{}.md", std::process::id()));
        let temp = temp_beside(&path);
        let _ = std::fs::remove_file(&path);
        let _ = std::fs::remove_file(&temp);

        write_text(&path, "one\n").unwrap();
        write_text(&path, "two\n").unwrap();
        let read = std::fs::read_to_string(&path).unwrap();
        let temp_gone = !temp.exists();
        let _ = std::fs::remove_file(&path);

        assert_eq!(read, "two\n");
        assert!(temp_gone);
    }
}
