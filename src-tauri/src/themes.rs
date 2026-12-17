use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager};

/** One saved palette. Built-in Light and Dark are not stored here. */
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct CustomTheme {
    pub name: String,
    pub bg: String,
    pub editor: String,
    pub preview: String,
    pub text: String,
    pub muted: String,
    pub accent: String,
    pub border: String,
    pub font: String,
}

/** themes.json: the active name, and the custom themes. */
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct ThemesFile {
    pub active: String,
    pub themes: Vec<CustomTheme>,
}

impl Default for ThemesFile {
    fn default() -> Self {
        Self {
            active: String::new(),
            themes: Vec::new(),
        }
    }
}

/// Read the saved themes. A missing or broken file is an empty file, so the app uses the system theme.
#[tauri::command]
pub fn load_themes(app: AppHandle) -> ThemesFile {
    let Ok(path) = themes_path(&app) else {
        return ThemesFile::default();
    };
    read_themes(&path).unwrap_or_default()
}

/// Replace themes.json with this file. The folder is created when it is missing.
#[tauri::command]
pub fn save_themes(app: AppHandle, themes: ThemesFile) -> Result<(), String> {
    let path = themes_path(&app)?;
    write_themes(&path, &themes)
}

fn themes_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|_| "Could not save themes.".to_string())?;
    Ok(dir.join("themes.json"))
}

fn read_themes(path: &Path) -> Result<ThemesFile, String> {
    let text = std::fs::read_to_string(path).map_err(|_| "Could not read themes.".to_string())?;
    serde_json::from_str(&text).map_err(|_| "Could not read themes.".to_string())
}

fn write_themes(path: &Path, file: &ThemesFile) -> Result<(), String> {
    let text = serde_json::to_string_pretty(file).map_err(|_| "Could not save themes.".to_string())?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|err| format!("Could not save themes. {err}"))?;
    }
    let temp = path.with_extension("json.latebra-tmp");
    if let Err(err) = std::fs::write(&temp, text) {
        return Err(format!("Could not save themes. {err}"));
    }
    if let Err(err) = std::fs::rename(&temp, path) {
        let _ = std::fs::remove_file(&temp);
        return Err(format!("Could not save themes. {err}"));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{read_themes, write_themes, CustomTheme, ThemesFile};

    #[test]
    fn themes_roundtrip() {
        let dir = std::env::temp_dir().join(format!("latebra-themes-{}", std::process::id()));
        let path = dir.join("themes.json");
        let _ = std::fs::remove_dir_all(&dir);

        let file = ThemesFile {
            active: "Custom".to_string(),
            themes: vec![CustomTheme {
                name: "Custom".to_string(),
                bg: "#112233".to_string(),
                editor: "#FFFFFF".to_string(),
                preview: "#EEEEEE".to_string(),
                text: "#111111".to_string(),
                muted: "#666666".to_string(),
                accent: "#2F5D50".to_string(),
                border: "#CCCCCC".to_string(),
                font: "Georgia".to_string(),
            }],
        };

        write_themes(&path, &file).unwrap();
        let read = read_themes(&path).unwrap();
        let _ = std::fs::remove_dir_all(&dir);

        assert_eq!(read, file);
    }
}
