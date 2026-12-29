use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager};

/** Saved window settings. */
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SettingsFile {
    #[serde(default = "default_margin_x")]
    pub margin_x: i32,
    #[serde(default)]
    pub autosave: bool,
    #[serde(default = "default_true")]
    pub line_wrap: bool,
    #[serde(default)]
    pub word_count: bool,
    #[serde(default)]
    pub spellcheck: bool,
    #[serde(default = "default_mode")]
    pub mode: String,
    #[serde(default = "default_editor_share")]
    pub editor_share: f64,
    #[serde(default = "default_true")]
    pub sync_scroll: bool,
    #[serde(default)]
    pub number_headings: bool,
    #[serde(default = "default_font_percent")]
    pub font_percent: i32,
    #[serde(default)]
    pub recent_paths: Vec<String>,
    #[serde(default)]
    pub last_folder: String,
    #[serde(default = "default_latex_suggest")]
    pub latex_suggest: String,
    #[serde(default)]
    pub latex_recent_commands: Vec<String>,
}

fn default_margin_x() -> i32 {
    56
}

fn default_true() -> bool {
    true
}

fn default_mode() -> String {
    "split".to_string()
}

fn default_editor_share() -> f64 {
    0.5
}

fn default_font_percent() -> i32 {
    100
}

fn default_latex_suggest() -> String {
    "common".to_string()
}

impl Default for SettingsFile {
    fn default() -> Self {
        Self {
            margin_x: default_margin_x(),
            autosave: false,
            line_wrap: true,
            word_count: false,
            spellcheck: false,
            mode: default_mode(),
            editor_share: default_editor_share(),
            sync_scroll: true,
            number_headings: false,
            font_percent: default_font_percent(),
            recent_paths: Vec::new(),
            last_folder: String::new(),
            latex_suggest: default_latex_suggest(),
            latex_recent_commands: Vec::new(),
        }
    }
}

/// Read the saved settings. A missing or broken file is the default settings.
#[tauri::command]
pub fn load_settings(app: AppHandle) -> SettingsFile {
    let Ok(path) = settings_path(&app) else {
        return SettingsFile::default();
    };
    read_settings(&path).unwrap_or_default()
}

/// Replace settings.json with this file. The folder is created when it is missing.
#[tauri::command]
pub fn save_settings(app: AppHandle, settings: SettingsFile) -> Result<(), String> {
    let path = settings_path(&app)?;
    write_settings(&path, &settings)
}

fn settings_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|_| "Could not save settings.".to_string())?;
    Ok(dir.join("settings.json"))
}

fn read_settings(path: &Path) -> Result<SettingsFile, String> {
    let text =
        std::fs::read_to_string(path).map_err(|_| "Could not read settings.".to_string())?;
    serde_json::from_str(&text).map_err(|_| "Could not read settings.".to_string())
}

fn write_settings(path: &Path, file: &SettingsFile) -> Result<(), String> {
    let text =
        serde_json::to_string_pretty(file).map_err(|_| "Could not save settings.".to_string())?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|err| format!("Could not save settings. {err}"))?;
    }
    let temp = path.with_extension("json.latebra-tmp");
    if let Err(err) = std::fs::write(&temp, text) {
        return Err(format!("Could not save settings. {err}"));
    }
    if let Err(err) = std::fs::rename(&temp, path) {
        let _ = std::fs::remove_file(&temp);
        return Err(format!("Could not save settings. {err}"));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{read_settings, write_settings, SettingsFile};

    #[test]
    fn settings_roundtrip() {
        let dir = std::env::temp_dir().join(format!("latebra-settings-{}", std::process::id()));
        let path = dir.join("settings.json");
        let _ = std::fs::remove_dir_all(&dir);

        let file = SettingsFile {
            margin_x: 72,
            autosave: true,
            line_wrap: false,
            word_count: true,
            spellcheck: true,
            mode: "editor".to_string(),
            editor_share: 0.4,
            sync_scroll: false,
            number_headings: true,
            font_percent: 120,
            recent_paths: vec!["C:\\Notes\\a.md".to_string()],
            last_folder: "C:\\Notes".to_string(),
            latex_suggest: "recent".to_string(),
            latex_recent_commands: vec!["\\frac".to_string(), "\\sqrt".to_string()],
        };

        write_settings(&path, &file).unwrap();
        let read = read_settings(&path).unwrap();
        let _ = std::fs::remove_dir_all(&dir);

        assert_eq!(read, file);
    }

    #[test]
    fn old_settings_keep_the_margin() {
        let file: SettingsFile = serde_json::from_str(r#"{ "marginX": 72 }"#).unwrap();
        assert_eq!(file.margin_x, 72);
        assert!(!file.autosave);
        assert!(file.line_wrap);
        assert!(!file.spellcheck);
        assert_eq!(file.mode, "split");
        assert!(file.recent_paths.is_empty());
        assert!(file.last_folder.is_empty());
        assert_eq!(file.latex_suggest, "common");
        assert!(file.latex_recent_commands.is_empty());
    }
}
