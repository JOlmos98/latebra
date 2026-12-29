fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(
            tauri_build::AppManifest::new().commands(&[
                "open_note",
                "write_note",
                "pick_save_note",
                "note_already_open",
                "ask_unsaved",
                "read_note",
                "read_dropped_note",
                "existing_paths",
                "create_example_note",
                "open_katex_guide",
                "load_themes",
                "save_themes",
                "load_pdf",
                "save_pdf",
                "print_note",
                "load_settings",
                "save_settings",
                "set_language",
                "take_opened_paths",
            ]),
        ),
    )
    .expect("failed to run tauri-build");
}
