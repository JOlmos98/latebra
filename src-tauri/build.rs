fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(
            tauri_build::AppManifest::new().commands(&[
                "open_note",
                "write_note",
                "save_note_as",
                "ask_unsaved",
                "load_themes",
                "save_themes",
                "load_pdf",
                "save_pdf",
                "print_note",
                "set_language",
            ]),
        ),
    )
    .expect("failed to run tauri-build");
}
