import { invoke } from "@tauri-apps/api/core";
import { inApp } from "$lib/files";

export type Lang = "en" | "es" | "fr";

const storageKey = "latebra-lang";

/** Visible chrome. The example note and the KaTeX guide follow the same language. */
const en = {
  file: "File",
  editor: "Editor",
  preview: "Preview",
  split: "Split",
  syncScroll: "Sync scroll",
  numberHeadings: "Number headings",
  table: "Table",
  createTable: "Create table",
  insertTableRow: "Insert row below",
  addTableColumn: "Add column",
  deleteTableRow: "Delete row",
  alignTableColumn: "Align column",
  tableNotInTable: "Place the cursor in a table first.",
  tableCannotDeleteHeader: "The header row cannot be deleted.",
  new: "New",
  open: "Open",
  save: "Save",
  saveAs: "Save As",
  copy: "Copy",
  copied: "Copied!",
  exportPdf: "Export PDF",
  openExample: "Open example file",
  openKatexGuide: "Open KaTeX guide",
  createFile: "Create file",
  openFile: "Open file",
  recents: "Recent",
  settings: "Settings",
  close: "Close",
  marginX: "Side margin (px)",
  autosave: "Autosave",
  lineWrap: "Line wrap",
  wordCount: "Word count",
  spellcheck: "Spell check",
  latexSuggest: "Commands shown in LaTeX IntelliSense",
  latexSuggestCommon: "10 most common",
  latexSuggestRecent: "10 most recent",
  words: "words",
  theme: "Theme",
  delete: "Delete",
  name: "Name",
  font: "Font",
  colorApp: "App",
  colorEditor: "Editor",
  colorPreview: "Preview",
  colorText: "Text",
  colorMuted: "Muted",
  colorAccent: "Accent",
  colorBorder: "Border",
  untitled: "Untitled",
  saved: "Saved",
  unsaved: "Unsaved",
  editorWidth: "Editor width",
  themeLight: "Light",
  themeDark: "Dark",
  language: "Language",
  cancel: "Cancel",
  print: "Print",
  headingColor: "Heading color",
  header: "Header",
  headerNone: "None",
  headerName: "Document name",
  headerHeading: "First heading",
  headerCustom: "Custom text",
  headerText: "Header text",
  documentName: "Document name",
  footer: "Footer",
  pageNumber: "Page number",
  pageNumberPlace: "Page number position",
  placeTopLeft: "Top left",
  placeTopCenter: "Top center",
  placeTopRight: "Top right",
  placeBottomLeft: "Bottom left",
  placeBottomCenter: "Bottom center",
  placeBottomRight: "Bottom right",
  pageNumberFormat: "Page number format",
  formatPlain: "1",
  formatTotal: "1 / 8",
  formatWord: "Page 1",
  hideHeaderFooterFirst: "Hide header and footer on first page",
  pageNumberFirst: "Page number on first page",
  marginMm: "Margin (mm)",
  fontPt: "Font size (pt)",
  hideCheckboxes: "Hide checkboxes",
  hideCodeBlocks: "Hide code blocks",
  watermark: "Watermark",
  watermarkNormal: "Normal",
  watermarkFaint: "Faint",
  watermarkHidden: "Hidden",
  printNotice: "Leave the system margins as they are.",
  openTabs: "Open documents",
  closeTab: "Close tab",
  newTab: "New tab",
  dropToOpen: "Drop to open",
  cmFind: "Find",
  cmReplace: "Replace",
  cmNext: "next",
  cmPrevious: "previous",
  cmAll: "all",
  cmMatchCase: "match case",
  cmRegexp: "regexp",
  cmByWord: "by word",
  cmReplaceOne: "replace",
  cmReplaceAll: "replace all",
  cmSearchClose: "close",
  cmCurrentMatch: "current match",
  cmOnLine: "on line",
  cmReplacedMatches: "replaced $ matches",
  cmReplacedMatchOnLine: "replaced match on line $",
} as const;

export type MessageKey = keyof typeof en;

const es: Record<MessageKey, string> = {
  file: "Archivo",
  editor: "Editor",
  preview: "Vista previa",
  split: "Dividido",
  syncScroll: "Sincronizar scroll",
  numberHeadings: "Numerar títulos",
  table: "Tabla",
  createTable: "Crear tabla",
  insertTableRow: "Insertar fila debajo",
  addTableColumn: "Añadir columna",
  deleteTableRow: "Borrar fila",
  alignTableColumn: "Alinear columna",
  tableNotInTable: "Coloca el cursor en una tabla.",
  tableCannotDeleteHeader: "No se puede borrar la fila de cabecera.",
  new: "Nuevo",
  open: "Abrir",
  save: "Guardar",
  saveAs: "Guardar como",
  copy: "Copiar",
  copied: "¡Copiado!",
  exportPdf: "Exportar PDF",
  openExample: "Abrir fichero ejemplo",
  openKatexGuide: "Abrir guía KaTeX",
  createFile: "Crear fichero",
  openFile: "Abrir fichero",
  recents: "Recientes",
  settings: "Configuración",
  close: "Cerrar",
  marginX: "Margen lateral (px)",
  autosave: "Autoguardado",
  lineWrap: "Ajuste de línea",
  wordCount: "Contar palabras",
  spellcheck: "Corrector ortográfico",
  latexSuggest: "Comandos mostrados en el IntelliSense de LaTeX",
  latexSuggestCommon: "10 más generales",
  latexSuggestRecent: "10 más recientes",
  words: "palabras",
  theme: "Tema",
  delete: "Eliminar",
  name: "Nombre",
  font: "Fuente",
  colorApp: "App",
  colorEditor: "Editor",
  colorPreview: "Vista previa",
  colorText: "Texto",
  colorMuted: "Atenuado",
  colorAccent: "Acento",
  colorBorder: "Borde",
  untitled: "Sin título",
  saved: "Guardado",
  unsaved: "Sin guardar",
  editorWidth: "Ancho del editor",
  themeLight: "Claro",
  themeDark: "Oscuro",
  language: "Idioma",
  cancel: "Cancelar",
  print: "Imprimir",
  headingColor: "Color de títulos",
  header: "Encabezado",
  headerNone: "Ninguno",
  headerName: "Nombre del documento",
  headerHeading: "Primer título",
  headerCustom: "Texto libre",
  headerText: "Texto del encabezado",
  documentName: "Nombre del documento",
  footer: "Pie",
  pageNumber: "Número de página",
  pageNumberPlace: "Posición del número",
  placeTopLeft: "Arriba izquierda",
  placeTopCenter: "Arriba centro",
  placeTopRight: "Arriba derecha",
  placeBottomLeft: "Abajo izquierda",
  placeBottomCenter: "Abajo centro",
  placeBottomRight: "Abajo derecha",
  pageNumberFormat: "Formato del número",
  formatPlain: "1",
  formatTotal: "1 / 8",
  formatWord: "Página 1",
  hideHeaderFooterFirst: "Ocultar encabezado y pie en la primera página",
  pageNumberFirst: "Número en la primera página",
  marginMm: "Margen (mm)",
  fontPt: "Tamaño de letra (pt)",
  hideCheckboxes: "Ocultar casillas",
  hideCodeBlocks: "Ocultar bloques de código",
  watermark: "Marca",
  watermarkNormal: "Normal",
  watermarkFaint: "Poca opacidad",
  watermarkHidden: "Oculta",
  printNotice: "Deja los márgenes del sistema.",
  openTabs: "Documentos abiertos",
  closeTab: "Cerrar pestaña",
  newTab: "Nueva pestaña",
  dropToOpen: "Suelta para abrir",
  cmFind: "Buscar",
  cmReplace: "Reemplazar",
  cmNext: "siguiente",
  cmPrevious: "anterior",
  cmAll: "todo",
  cmMatchCase: "mayúsculas",
  cmRegexp: "regexp",
  cmByWord: "palabra",
  cmReplaceOne: "reemplazar",
  cmReplaceAll: "reemplazar todo",
  cmSearchClose: "cerrar",
  cmCurrentMatch: "coincidencia actual",
  cmOnLine: "en la línea",
  cmReplacedMatches: "$ coincidencias reemplazadas",
  cmReplacedMatchOnLine: "coincidencia reemplazada en la línea $",
};

const fr: Record<MessageKey, string> = {
  file: "Fichier",
  editor: "Éditeur",
  preview: "Aperçu",
  split: "Divisé",
  syncScroll: "Défilement lié",
  numberHeadings: "Numéroter les titres",
  table: "Tableau",
  createTable: "Créer un tableau",
  insertTableRow: "Insérer une ligne en dessous",
  addTableColumn: "Ajouter une colonne",
  deleteTableRow: "Supprimer la ligne",
  alignTableColumn: "Aligner la colonne",
  tableNotInTable: "Placez le curseur dans un tableau.",
  tableCannotDeleteHeader: "La ligne d'en-tête ne peut pas être supprimée.",
  new: "Nouveau",
  open: "Ouvrir",
  save: "Enregistrer",
  saveAs: "Enregistrer sous",
  copy: "Copier",
  copied: "Copié !",
  exportPdf: "Exporter PDF",
  openExample: "Ouvrir le fichier d'exemple",
  openKatexGuide: "Ouvrir le guide KaTeX",
  createFile: "Créer un fichier",
  openFile: "Ouvrir un fichier",
  recents: "Récents",
  settings: "Paramètres",
  close: "Fermer",
  marginX: "Marge latérale (px)",
  autosave: "Enregistrement auto",
  lineWrap: "Retour à la ligne",
  wordCount: "Compter les mots",
  spellcheck: "Correcteur orthographique",
  latexSuggest: "Commandes affichées dans l'IntelliSense LaTeX",
  latexSuggestCommon: "10 plus courantes",
  latexSuggestRecent: "10 plus récentes",
  words: "mots",
  theme: "Thème",
  delete: "Supprimer",
  name: "Nom",
  font: "Police",
  colorApp: "App",
  colorEditor: "Éditeur",
  colorPreview: "Aperçu",
  colorText: "Texte",
  colorMuted: "Atténué",
  colorAccent: "Accent",
  colorBorder: "Bordure",
  untitled: "Sans titre",
  saved: "Enregistré",
  unsaved: "Non enregistré",
  editorWidth: "Largeur de l'éditeur",
  themeLight: "Clair",
  themeDark: "Sombre",
  language: "Langue",
  cancel: "Annuler",
  print: "Imprimer",
  headingColor: "Couleur des titres",
  header: "En-tête",
  headerNone: "Aucun",
  headerName: "Nom du document",
  headerHeading: "Premier titre",
  headerCustom: "Texte libre",
  headerText: "Texte de l'en-tête",
  documentName: "Nom du document",
  footer: "Pied de page",
  pageNumber: "Numéro de page",
  pageNumberPlace: "Position du numéro",
  placeTopLeft: "En haut à gauche",
  placeTopCenter: "En haut au centre",
  placeTopRight: "En haut à droite",
  placeBottomLeft: "En bas à gauche",
  placeBottomCenter: "En bas au centre",
  placeBottomRight: "En bas à droite",
  pageNumberFormat: "Format du numéro",
  formatPlain: "1",
  formatTotal: "1 / 8",
  formatWord: "Page 1",
  hideHeaderFooterFirst: "Masquer l'en-tête et le pied sur la première page",
  pageNumberFirst: "Numéro sur la première page",
  marginMm: "Marge (mm)",
  fontPt: "Taille de police (pt)",
  hideCheckboxes: "Masquer les cases",
  hideCodeBlocks: "Masquer les blocs de code",
  watermark: "Marque",
  watermarkNormal: "Normale",
  watermarkFaint: "Peu opaque",
  watermarkHidden: "Masquée",
  printNotice: "Laissez les marges du système.",
  openTabs: "Documents ouverts",
  closeTab: "Fermer l'onglet",
  newTab: "Nouvel onglet",
  dropToOpen: "Déposer pour ouvrir",
  cmFind: "Rechercher",
  cmReplace: "Remplacer",
  cmNext: "suivant",
  cmPrevious: "précédent",
  cmAll: "tout",
  cmMatchCase: "respecter la casse",
  cmRegexp: "regexp",
  cmByWord: "mot entier",
  cmReplaceOne: "remplacer",
  cmReplaceAll: "tout remplacer",
  cmSearchClose: "fermer",
  cmCurrentMatch: "occurrence actuelle",
  cmOnLine: "à la ligne",
  cmReplacedMatches: "$ occurrences remplacées",
  cmReplacedMatchOnLine: "occurrence remplacée à la ligne $",
};

const tables: Record<Lang, Record<MessageKey, string>> = { en, es, fr };

/** Native names, so the picker stays readable in every UI language. */
export const languageChoices: { id: Lang; label: string }[] = [
  { id: "en", label: "English" },
  { id: "es", label: "Español" },
  { id: "fr", label: "Français" },
];

/** Spanish or French when the tag matches. Anything else is English. */
export function languageFromTag(tag: string): Lang {
  const lower = tag.trim().toLowerCase();
  if (lower === "es" || lower.startsWith("es-")) {
    return "es";
  }
  if (lower === "fr" || lower.startsWith("fr-")) {
    return "fr";
  }
  return "en";
}

function isLang(value: string | null): value is Lang {
  return value === "en" || value === "es" || value === "fr";
}

/** Saved choice, or the system language on the first visit. */
export function readLanguage(): Lang {
  try {
    const saved = localStorage.getItem(storageKey);
    if (isLang(saved)) {
      return saved;
    }
  } catch {
    // Private mode can block storage. The system language still works.
  }
  if (typeof navigator === "undefined") {
    return "en";
  }
  return languageFromTag(navigator.language);
}

/** Remember the choice so the next visit does not follow the system again. */
export function saveLanguage(lang: Lang): void {
  try {
    localStorage.setItem(storageKey, lang);
  } catch {
    // The session still uses the language even if it cannot be stored.
  }
}

/** One UI string in the active language. */
export function t(lang: Lang, key: MessageKey): string {
  return tables[lang][key];
}

/** CodeMirror search panel strings, keyed by the English phrases the editor looks up. */
export function editorSearchPhrases(lang: Lang): Record<string, string> {
  return {
    Find: t(lang, "cmFind"),
    Replace: t(lang, "cmReplace"),
    next: t(lang, "cmNext"),
    previous: t(lang, "cmPrevious"),
    all: t(lang, "cmAll"),
    "match case": t(lang, "cmMatchCase"),
    regexp: t(lang, "cmRegexp"),
    "by word": t(lang, "cmByWord"),
    replace: t(lang, "cmReplaceOne"),
    "replace all": t(lang, "cmReplaceAll"),
    close: t(lang, "cmSearchClose"),
    "current match": t(lang, "cmCurrentMatch"),
    "on line": t(lang, "cmOnLine"),
    "replaced $ matches": t(lang, "cmReplacedMatches"),
    "replaced match on line $": t(lang, "cmReplacedMatchOnLine"),
  };
}

/** Store the language for the native dialogs. Outside the app this does nothing. */
export function applyNativeLanguage(lang: Lang): void {
  if (!inApp()) {
    return;
  }
  invoke("set_language", { language: lang }).catch(() => {});
}

/** Fail at startup in dev if a language is missing a key or the system tag is misread. */
function checkI18n(): void {
  const keys = Object.keys(en) as MessageKey[];
  for (const key of keys) {
    if (!es[key] || !fr[key]) {
      throw new Error(`i18n failed: missing ${key}`);
    }
  }
  if (Object.keys(es).length !== keys.length || Object.keys(fr).length !== keys.length) {
    throw new Error("i18n failed: language tables have different keys");
  }
  if (languageFromTag("es-ES") !== "es") {
    throw new Error("i18n failed: es-ES should be Spanish");
  }
  if (languageFromTag("fr-FR") !== "fr") {
    throw new Error("i18n failed: fr-FR should be French");
  }
  if (languageFromTag("de-DE") !== "en") {
    throw new Error("i18n failed: de-DE should be English");
  }
  if (editorSearchPhrases("es").Find !== "Buscar" || editorSearchPhrases("fr").Replace !== "Remplacer") {
    throw new Error("i18n failed: search phrases");
  }
}

if (import.meta.env.DEV && typeof window !== "undefined") {
  checkI18n();
}
