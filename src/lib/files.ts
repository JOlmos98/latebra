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
