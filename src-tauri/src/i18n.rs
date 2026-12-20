use std::sync::Mutex;

/// English until the frontend sends the saved or system language.
static LANGUAGE: Mutex<&str> = Mutex::new("en");

/// Keep only en, es, and fr. Anything else stays English.
pub fn set_language(lang: &str) {
    let next = match lang {
        "es" => "es",
        "fr" => "fr",
        _ => "en",
    };
    if let Ok(mut current) = LANGUAGE.lock() {
        *current = next;
    }
}

fn language() -> &'static str {
    match LANGUAGE.lock() {
        Ok(current) => *current,
        Err(_) => "en",
    }
}

pub fn menu_file() -> &'static str {
    match language() {
        "es" => "Archivo",
        "fr" => "Fichier",
        _ => "File",
    }
}

pub fn menu_new() -> &'static str {
    match language() {
        "es" => "Nuevo",
        "fr" => "Nouveau",
        _ => "New",
    }
}

pub fn menu_open() -> &'static str {
    match language() {
        "es" => "Abrir",
        "fr" => "Ouvrir",
        _ => "Open",
    }
}

pub fn menu_save() -> &'static str {
    match language() {
        "es" => "Guardar",
        "fr" => "Enregistrer",
        _ => "Save",
    }
}

pub fn menu_save_as() -> &'static str {
    match language() {
        "es" => "Guardar como",
        "fr" => "Enregistrer sous",
        _ => "Save As",
    }
}

pub fn open_title() -> &'static str {
    menu_open()
}

pub fn save_title() -> &'static str {
    menu_save()
}

pub fn markdown_filter() -> &'static str {
    "Markdown"
}

pub fn all_files() -> &'static str {
    match language() {
        "es" => "Todos los archivos",
        "fr" => "Tous les fichiers",
        _ => "All files",
    }
}

pub fn save_changes(name: &str) -> String {
    match language() {
        "es" => format!("¿Guardar los cambios de {name}?"),
        "fr" => format!("Enregistrer les modifications de {name} ?"),
        _ => format!("Save changes to {name}?"),
    }
}

pub fn already_open() -> String {
    match language() {
        "es" => "Ese archivo ya está abierto en otra pestaña.".to_string(),
        "fr" => "Ce fichier est déjà ouvert dans un autre onglet.".to_string(),
        _ => "That file is already open in another tab.".to_string(),
    }
}

pub fn could_not_save(err: &std::io::Error) -> String {
    match language() {
        "es" => format!("No se pudo guardar el archivo. {err}"),
        "fr" => format!("Impossible d'enregistrer le fichier. {err}"),
        _ => format!("Could not save the file. {err}"),
    }
}

pub fn could_not_open(err: &std::io::Error) -> String {
    match language() {
        "es" => format!("No se pudo abrir el archivo. {err}"),
        "fr" => format!("Impossible d'ouvrir le fichier. {err}"),
        _ => format!("Could not open the file. {err}"),
    }
}

pub fn not_utf8() -> String {
    match language() {
        "es" => "Este archivo no es texto UTF-8.".to_string(),
        "fr" => "Ce fichier n'est pas du texte UTF-8.".to_string(),
        _ => "This file is not UTF-8 text.".to_string(),
    }
}

pub fn bad_path() -> String {
    match language() {
        "es" => "La ruta del archivo no es texto válido.".to_string(),
        "fr" => "Le chemin du fichier n'est pas un texte valide.".to_string(),
        _ => "The file path is not valid text.".to_string(),
    }
}

pub fn dialog_failed() -> String {
    match language() {
        "es" => "No se pudo abrir el diálogo.".to_string(),
        "fr" => "Impossible d'ouvrir la boîte de dialogue.".to_string(),
        _ => "Could not open the dialog.".to_string(),
    }
}
