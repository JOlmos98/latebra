use std::path::Path;
use std::sync::Mutex;

use tauri::State;

/// Paths the system asked Latebra to open, waiting for the window to take them.
pub struct PendingOpenPaths(pub Mutex<Vec<String>>);

impl PendingOpenPaths {
    /// Empty queue, ready for the first argv.
    pub fn new() -> Self {
        Self(Mutex::new(Vec::new()))
    }
}

/// True for `.md`, `.markdown`, and `.txt`, ignoring case.
pub fn is_note_path(path: &str) -> bool {
    let trimmed = path.trim();
    let slash = last_slash(trimmed);
    let name = match slash {
        Some(index) => &trimmed[index + 1..],
        None => trimmed,
    };
    let Some(dot) = name.rfind('.') else {
        return false;
    };
    if dot == name.len() - 1 {
        return false;
    }
    let ext = name[dot + 1..].to_ascii_lowercase();
    ext == "md" || ext == "markdown" || ext == "txt"
}

/// Note paths from argv. The first argument is the executable and is skipped.
/// Flags that start with `-` are skipped. A relative path is joined to `cwd`.
pub fn note_paths_from_args(args: &[String], cwd: &str) -> Vec<String> {
    let mut notes = Vec::new();
    for arg in args.iter().skip(1) {
        if arg.starts_with('-') {
            continue;
        }
        let path = absolute_arg(arg, cwd);
        if is_note_path(&path) {
            notes.push(path);
        }
    }
    notes
}

/// Last `/` or `\` in `path`, if the path has a folder.
fn last_slash(path: &str) -> Option<usize> {
    let forward = path.rfind('/');
    let backward = path.rfind('\\');
    match (forward, backward) {
        (Some(left), Some(right)) => Some(left.max(right)),
        (Some(left), None) => Some(left),
        (None, Some(right)) => Some(right),
        (None, None) => None,
    }
}

/// Keep an absolute path. Join a relative one to the process working directory.
fn absolute_arg(arg: &str, cwd: &str) -> String {
    let path = Path::new(arg);
    if path.is_absolute() {
        return arg.to_string();
    }
    Path::new(cwd).join(path).to_string_lossy().into_owned()
}

/// Add paths to the queue the window will open.
pub fn push_pending(pending: &PendingOpenPaths, paths: Vec<String>) {
    if paths.is_empty() {
        return;
    }
    if let Ok(mut queue) = pending.0.lock() {
        queue.extend(paths);
    }
}

/// Hand the waiting paths to the window and clear the queue.
#[tauri::command]
pub fn take_opened_paths(pending: State<PendingOpenPaths>) -> Vec<String> {
    match pending.0.lock() {
        Ok(mut queue) => queue.drain(..).collect(),
        Err(_) => Vec::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::{is_note_path, note_paths_from_args};
    use std::path::Path;

    fn args(items: &[&str]) -> Vec<String> {
        items.iter().map(|item| item.to_string()).collect()
    }

    #[test]
    fn keeps_a_note_with_spaces_and_skips_flags() {
        let cwd = std::env::temp_dir();
        let cwd_text = cwd.to_str().expect("temp dir");
        let note = cwd.join("mi nota.md");
        let note_text = note.to_str().expect("note path").to_string();
        let parsed = note_paths_from_args(
            &args(&["latebra", "--flag", &note_text, "-v"]),
            cwd_text,
        );
        assert_eq!(parsed, vec![note_text]);
    }

    #[test]
    fn joins_a_relative_path_to_the_working_directory() {
        let cwd = std::env::temp_dir();
        let cwd_text = cwd.to_str().expect("temp dir");
        let parsed = note_paths_from_args(&args(&["latebra", "diario.md"]), cwd_text);
        let expected = Path::new(cwd_text)
            .join("diario.md")
            .to_string_lossy()
            .into_owned();
        assert_eq!(parsed, vec![expected]);
    }

    #[test]
    fn keeps_markdown_and_txt_and_drops_other_files() {
        let cwd = std::env::temp_dir();
        let cwd_text = cwd.to_str().expect("temp dir");
        let parsed = note_paths_from_args(
            &args(&["latebra", "foto.png", "NOTA.MD", "hoja.markdown", "c.txt"]),
            cwd_text,
        );
        assert_eq!(parsed.len(), 3);
        assert!(parsed[0].ends_with("NOTA.MD"));
        assert!(parsed[1].ends_with("hoja.markdown"));
        assert!(parsed[2].ends_with("c.txt"));
        assert!(!is_note_path("foto.png"));
        assert!(is_note_path("NOTA.MD"));
    }
}
