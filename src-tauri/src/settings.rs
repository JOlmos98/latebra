use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager};

/** Saved window settings. */
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SettingsFile {
    pub margin_x: i32,
}

impl Default for SettingsFile {
    fn default() -> Self {
        Self { margin_x: 56 }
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

        let file = SettingsFile { margin_x: 72 };

        write_settings(&path, &file).unwrap();
        let read = read_settings(&path).unwrap();
        let _ = std::fs::remove_dir_all(&dir);

        assert_eq!(read, file);
    }
}
