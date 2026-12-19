use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager};

/** Saved PDF export options. The document name is not stored here. */
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PdfFile {
    pub heading_color: String,
    pub number_headings: bool,
    pub header_source: String,
    pub header_text: String,
    pub footer_text: String,
    pub page_number: bool,
    pub page_number_place: String,
    pub page_number_format: String,
    pub hide_header_footer_first: bool,
    pub page_number_first: bool,
    pub margin_mm: i32,
    pub font_pt: i32,
    pub hide_checkboxes: bool,
    pub hide_code_blocks: bool,
}

impl Default for PdfFile {
    fn default() -> Self {
        Self {
            heading_color: "#1C1C1C".to_string(),
            number_headings: false,
            header_source: "none".to_string(),
            header_text: String::new(),
            footer_text: String::new(),
            page_number: false,
            page_number_place: "bottom-center".to_string(),
            page_number_format: "plain".to_string(),
            hide_header_footer_first: false,
            page_number_first: true,
            margin_mm: 20,
            font_pt: 12,
            hide_checkboxes: false,
            hide_code_blocks: false,
        }
    }
}

/// Read the saved PDF options. A missing or broken file is the default options.
#[tauri::command]
pub fn load_pdf(app: AppHandle) -> PdfFile {
    let Ok(path) = pdf_path(&app) else {
        return PdfFile::default();
    };
    read_pdf(&path).unwrap_or_default()
}

/// Replace pdf.json with this file. The folder is created when it is missing.
#[tauri::command]
pub fn save_pdf(app: AppHandle, pdf: PdfFile) -> Result<(), String> {
    let path = pdf_path(&app)?;
    write_pdf(&path, &pdf)
}

fn pdf_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|_| "Could not save PDF options.".to_string())?;
    Ok(dir.join("pdf.json"))
}

fn read_pdf(path: &Path) -> Result<PdfFile, String> {
    let text = std::fs::read_to_string(path).map_err(|_| "Could not read PDF options.".to_string())?;
    serde_json::from_str(&text).map_err(|_| "Could not read PDF options.".to_string())
}

fn write_pdf(path: &Path, file: &PdfFile) -> Result<(), String> {
    let text =
        serde_json::to_string_pretty(file).map_err(|_| "Could not save PDF options.".to_string())?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|err| format!("Could not save PDF options. {err}"))?;
    }
    let temp = path.with_extension("json.latebra-tmp");
    if let Err(err) = std::fs::write(&temp, text) {
        return Err(format!("Could not save PDF options. {err}"));
    }
    if let Err(err) = std::fs::rename(&temp, path) {
        let _ = std::fs::remove_file(&temp);
        return Err(format!("Could not save PDF options. {err}"));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{read_pdf, write_pdf, PdfFile};

    #[test]
    fn pdf_roundtrip() {
        let dir = std::env::temp_dir().join(format!("latebra-pdf-{}", std::process::id()));
        let path = dir.join("pdf.json");
        let _ = std::fs::remove_dir_all(&dir);

        let file = PdfFile {
            heading_color: "#2F5D50".to_string(),
            number_headings: true,
            header_source: "name".to_string(),
            header_text: "Notes".to_string(),
            footer_text: "Draft".to_string(),
            page_number: true,
            page_number_place: "bottom-right".to_string(),
            page_number_format: "total".to_string(),
            hide_header_footer_first: true,
            page_number_first: false,
            margin_mm: 18,
            font_pt: 11,
            hide_checkboxes: true,
            hide_code_blocks: true,
        };

        write_pdf(&path, &file).unwrap();
        let read = read_pdf(&path).unwrap();
        let _ = std::fs::remove_dir_all(&dir);

        assert_eq!(read, file);
    }
}
