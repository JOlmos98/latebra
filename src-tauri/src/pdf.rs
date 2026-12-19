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
    /// Latebra mark: normal, faint, or hidden. Missing in an old file stays normal.
    #[serde(default = "default_watermark")]
    pub watermark: String,
}

fn default_watermark() -> String {
    "normal".to_string()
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
            watermark: default_watermark(),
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

/// Open the system print dialog. On Windows, WebView2 headers and footers stay off.
#[tauri::command]
pub fn print_note(app: AppHandle) -> Result<(), String> {
    #[cfg(windows)]
    {
        print_windows(&app)
    }
    #[cfg(not(windows))]
    {
        let _ = app;
        Err("Print is only wired on Windows.".to_string())
    }
}

#[cfg(windows)]
fn print_windows(app: &AppHandle) -> Result<(), String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Could not print.".to_string())?;
    let (tx, rx) = std::sync::mpsc::channel();
    window
        .with_webview(move |webview| {
            let result = show_system_print(&webview);
            let _ = tx.send(result);
        })
        .map_err(|_| "Could not print.".to_string())?;
    rx.recv().map_err(|_| "Could not print.".to_string())?
}

/// Build quiet print settings, then open the Windows printer dialog.
#[cfg(windows)]
fn show_system_print(webview: &tauri::webview::PlatformWebview) -> Result<(), String> {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        COREWEBVIEW2_PRINT_DIALOG_KIND_SYSTEM, ICoreWebView2_16, ICoreWebView2Environment6,
    };
    use windows::core::Interface;

    let fail = || "Could not print.".to_string();
    unsafe {
        let env6: ICoreWebView2Environment6 = webview.environment().cast().map_err(|_| fail())?;
        let settings = env6.CreatePrintSettings().map_err(|_| fail())?;
        settings
            .SetShouldPrintHeaderAndFooter(false)
            .map_err(|_| fail())?;
        settings
            .SetShouldPrintBackgrounds(true)
            .map_err(|_| fail())?;
        settings.SetMarginTop(0.0).map_err(|_| fail())?;
        settings.SetMarginBottom(0.0).map_err(|_| fail())?;
        settings.SetMarginLeft(0.0).map_err(|_| fail())?;
        settings.SetMarginRight(0.0).map_err(|_| fail())?;

        let core = webview.controller().CoreWebView2().map_err(|_| fail())?;
        let core16: ICoreWebView2_16 = core.cast().map_err(|_| fail())?;
        // ponytail: ShowPrintUI cannot take PrintSettings. The system dialog is the one
        // that omits the WebView2 title and URL. If a runtime still prints tauri.localhost,
        // pick a printer here and call Print with these settings, with no second Latebra dialog.
        let _ = settings;
        core16
            .ShowPrintUI(COREWEBVIEW2_PRINT_DIALOG_KIND_SYSTEM)
            .map_err(|_| fail())?;
    }
    Ok(())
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
            watermark: "faint".to_string(),
        };

        write_pdf(&path, &file).unwrap();
        let read = read_pdf(&path).unwrap();
        let _ = std::fs::remove_dir_all(&dir);

        assert_eq!(read, file);
    }

    #[test]
    fn pdf_without_watermark_keeps_other_fields() {
        let text = r##"{
            "headingColor": "#2F5D50",
            "numberHeadings": true,
            "headerSource": "name",
            "headerText": "Notes",
            "footerText": "Draft",
            "pageNumber": true,
            "pageNumberPlace": "bottom-right",
            "pageNumberFormat": "total",
            "hideHeaderFooterFirst": true,
            "pageNumberFirst": false,
            "marginMm": 18,
            "fontPt": 11,
            "hideCheckboxes": true,
            "hideCodeBlocks": true
        }"##;
        let file: PdfFile = serde_json::from_str(text).unwrap();
        assert_eq!(file.watermark, "normal");
        assert_eq!(file.heading_color, "#2F5D50");
        assert_eq!(file.margin_mm, 18);
        assert!(file.page_number);
    }
}
