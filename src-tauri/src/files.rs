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
pub async fn open_note(app: AppHandle, last_folder: Option<String>) -> Result<Option<OpenedNote>, String> {
    run_dialog(move || open_note_sync(app, last_folder.unwrap_or_default())).await?
}

fn open_note_sync(app: AppHandle, last_folder: String) -> Result<Option<OpenedNote>, String> {
    let picked = pick_open_path(&app, &last_folder);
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
/// `quiet` skips the error dialog, so autosave does not repeat it.
#[tauri::command]
pub async fn write_note(
    app: AppHandle,
    path: String,
    text: String,
    quiet: Option<bool>,
) -> Result<(), String> {
    run_dialog(move || write_note_sync(app, path, text, quiet.unwrap_or(false))).await?
}

fn write_note_sync(app: AppHandle, path: String, text: String, quiet: bool) -> Result<(), String> {
    if quiet {
        return write_text(Path::new(&path), &text);
    }
    write_or_warn(&app, Path::new(&path), &text)
}

/// Read a note that is already on disk. A missing file fails without a dialog.
#[tauri::command]
pub fn read_note(path: String) -> Result<OpenedNote, String> {
    let path_buf = PathBuf::from(&path);
    let text = read_utf8(&path_buf)?;
    Ok(OpenedNote { path, text })
}

/// Read a dropped note. A bad file shows an error, the same as Open.
#[tauri::command]
pub async fn read_dropped_note(app: AppHandle, path: String) -> Result<OpenedNote, String> {
    run_dialog(move || read_dropped_note_sync(app, path)).await?
}

fn read_dropped_note_sync(app: AppHandle, path: String) -> Result<OpenedNote, String> {
    let path_buf = PathBuf::from(&path);
    let text = match read_utf8(&path_buf) {
        Ok(text) => text,
        Err(message) => {
            show_error(&app, &message);
            return Err(message);
        }
    };
    Ok(OpenedNote { path, text })
}

/// Paths from `paths` that still exist as files.
#[tauri::command]
pub fn existing_paths(paths: Vec<String>) -> Vec<String> {
    paths
        .into_iter()
        .filter(|path| Path::new(path).is_file())
        .collect()
}

/// Write the sample note to the first free Untitled name in Documents.
#[tauri::command]
pub async fn create_example_note(app: AppHandle, text: String) -> Result<OpenedNote, String> {
    run_dialog(move || create_example_note_sync(app, text)).await?
}

fn create_example_note_sync(app: AppHandle, text: String) -> Result<OpenedNote, String> {
    let dir = documents_dir(&app)?;
    let path = next_untitled_path(&dir);
    write_or_warn(&app, &path, &text)?;
    let path = path_text(&path)?;
    Ok(OpenedNote { path, text })
}

/// Open Documents/katex.md, or write `text` there when the file is missing.
#[tauri::command]
pub async fn open_katex_guide(app: AppHandle, text: String) -> Result<OpenedNote, String> {
    run_dialog(move || open_katex_guide_sync(app, text)).await?
}

fn open_katex_guide_sync(app: AppHandle, text: String) -> Result<OpenedNote, String> {
    let dir = documents_dir(&app)?;
    match open_katex_in_dir(&dir, &text) {
        Ok(note) => Ok(note),
        Err(message) => {
            show_error(&app, &message);
            Err(message)
        }
    }
}

/// Documents folder, created when it is missing.
fn documents_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .document_dir()
        .map_err(|_| "Could not find Documents.".to_string())?;
    std::fs::create_dir_all(&dir).map_err(|err| i18n::could_not_save(&err))?;
    Ok(dir)
}

/// `katex.md` in `dir`. An existing file is read and left as it is.
fn open_katex_in_dir(dir: &Path, text: &str) -> Result<OpenedNote, String> {
    let path = dir.join("katex.md");
    let kept = if path.is_file() {
        read_utf8(&path)?
    } else {
        write_text(&path, text)?;
        text.to_string()
    };
    let path = path_text(&path)?;
    Ok(OpenedNote { path, text: kept })
}

/// `Untitled.md`, then `Untitled-2.md`, `Untitled-3.md`, and so on.
fn next_untitled_path(dir: &Path) -> PathBuf {
    let first = dir.join("Untitled.md");
    if !first.exists() {
        return first;
    }
    let mut n = 2;
    loop {
        let candidate = dir.join(format!("Untitled-{n}.md"));
        if !candidate.exists() {
            return candidate;
        }
        n += 1;
        // ponytail: stop after many names and fall back to the process id.
        if n > 9999 {
            return dir.join(format!("Untitled-{}.md", std::process::id()));
        }
    }
}

/// Ask where to save. Cancel returns `None`. The file is not written yet.
#[tauri::command]
pub async fn pick_save_note(
    app: AppHandle,
    suggested_name: String,
    last_folder: Option<String>,
) -> Result<Option<String>, String> {
    run_dialog(move || pick_save_note_sync(app, suggested_name, last_folder.unwrap_or_default())).await?
}

fn pick_save_note_sync(
    app: AppHandle,
    suggested_name: String,
    last_folder: String,
) -> Result<Option<String>, String> {
    let Some(path) = pick_save_path(&app, &suggested_name, &last_folder) else {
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

fn pick_open_path(app: &AppHandle, last_folder: &str) -> Option<PathBuf> {
    let picked = file_dialog(app, last_folder)
        .add_filter(i18n::markdown_filter(), &["md", "markdown", "txt"])
        .add_filter(i18n::all_files(), &["*"])
        .set_title(i18n::open_title())
        .blocking_pick_file()?;
    picked.into_path().ok()
}

fn pick_save_path(app: &AppHandle, suggested_name: &str, last_folder: &str) -> Option<PathBuf> {
    let picked = file_dialog(app, last_folder)
        .add_filter(i18n::markdown_filter(), &["md", "markdown", "txt"])
        .add_filter(i18n::all_files(), &["*"])
        .set_file_name(suggested_name)
        .set_title(i18n::save_title())
        .blocking_save_file()?;
    picked.into_path().ok()
}

/// File dialog tied to the Latebra window. Starts in `last_folder` when that folder still exists.
fn file_dialog(app: &AppHandle, last_folder: &str) -> FileDialogBuilder<tauri::Wry> {
    let mut dialog = app.dialog().file();
    if let Some(window) = app.get_webview_window("main") {
        dialog = dialog.set_parent(&window);
    }
    let folder = Path::new(last_folder);
    if folder.is_dir() {
        dialog = dialog.set_directory(folder);
    }
    dialog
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
    use super::{next_untitled_path, open_katex_in_dir, temp_beside, write_text};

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

    #[test]
    fn untitled_name_skips_files_that_already_exist() {
        let dir = std::env::temp_dir().join(format!("latebra-untitled-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();

        let first = next_untitled_path(&dir);
        assert_eq!(first.file_name().unwrap(), "Untitled.md");
        std::fs::write(&first, "one\n").unwrap();

        let second = next_untitled_path(&dir);
        let _ = std::fs::remove_dir_all(&dir);

        assert_eq!(second.file_name().unwrap(), "Untitled-2.md");
    }

    #[test]
    fn katex_guide_creates_once_and_then_keeps_the_file() {
        let dir = std::env::temp_dir().join(format!("latebra-katex-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();

        let created = open_katex_in_dir(&dir, "guide\n").unwrap();
        assert_eq!(
            std::path::Path::new(&created.path).file_name().unwrap(),
            "katex.md"
        );
        assert_eq!(created.text, "guide\n");

        std::fs::write(&created.path, "edited\n").unwrap();
        let opened = open_katex_in_dir(&dir, "guide\n").unwrap();
        let _ = std::fs::remove_dir_all(&dir);

        assert_eq!(opened.text, "edited\n");
        assert_eq!(opened.path, created.path);
    }
}
