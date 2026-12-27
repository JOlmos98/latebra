import { invoke, isTauri } from "@tauri-apps/api/core";

export type UnsavedChoice = "save" | "discard" | "cancel";

export type OpenedNote = {
  path: string;
  text: string;
};

/** True inside the Latebra window, where the file dialogs exist. */
export function inApp(): boolean {
  return isTauri();
}

/** Pick a file and read it. Null means the person cancelled. */
export function openNote(): Promise<OpenedNote | null> {
  return invoke<OpenedNote | null>("open_note");
}

/** Write the note to a path it already has. */
export function writeNote(path: string, text: string): Promise<void> {
  return invoke("write_note", { path, text });
}

/** Write without the error dialog. Autosave uses this. */
export function writeNoteQuiet(path: string, text: string): Promise<void> {
  return invoke("write_note", { path, text, quiet: true });
}

/** Ask for a path without writing. Null means the person cancelled. */
export function pickSaveNote(suggestedName: string): Promise<string | null> {
  return invoke<string | null>("pick_save_note", { suggestedName });
}

/** Native notice that this path is already open in another tab. */
export function noteAlreadyOpen(): Promise<void> {
  return invoke("note_already_open");
}

/** Yes saves, No discards, Cancel stays. */
export function askUnsaved(name: string): Promise<UnsavedChoice> {
  return invoke<UnsavedChoice>("ask_unsaved", { name });
}

/** Read a path that is already known. A missing file fails. */
export function readNote(path: string): Promise<OpenedNote> {
  return invoke<OpenedNote>("read_note", { path });
}

/** Paths that still exist as files. */
export function existingPaths(paths: string[]): Promise<string[]> {
  if (!inApp()) {
    return Promise.resolve(paths);
  }
  return invoke<string[]>("existing_paths", { paths });
}

/** Write the sample note to a free Untitled name in Documents. */
export function createExampleNote(text: string): Promise<OpenedNote> {
  return invoke<OpenedNote>("create_example_note", { text });
}

/** Open Documents/katex.md, or create it with `text` when it is missing. */
export function openKatexGuide(text: string): Promise<OpenedNote> {
  return invoke<OpenedNote>("open_katex_guide", { text });
}
