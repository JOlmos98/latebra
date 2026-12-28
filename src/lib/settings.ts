import { invoke } from "@tauri-apps/api/core";
import { inApp } from "$lib/files";

export type ViewMode = "editor" | "preview" | "split";

/** Which ten commands the KaTeX menu shows after a bare backslash. */
export type LatexSuggest = "common" | "recent";

/** Saved window settings. More fields can join this file later. */
export type SettingsFile = {
  marginX: number;
  autosave: boolean;
  lineWrap: boolean;
  wordCount: boolean;
  spellcheck: boolean;
  mode: ViewMode;
  editorShare: number;
  syncScroll: boolean;
  numberHeadings: boolean;
  fontPercent: number;
  recentPaths: string[];
  lastFolder: string;
  latexSuggest: LatexSuggest;
  latexRecentCommands: string[];
};

export const defaultSettings: SettingsFile = {
  marginX: 56,
  autosave: false,
  lineWrap: true,
  wordCount: false,
  spellcheck: false,
  mode: "split",
  editorShare: 0.5,
  syncScroll: true,
  numberHeadings: false,
  fontPercent: 100,
  recentPaths: [],
  lastFolder: "",
  latexSuggest: "common",
  latexRecentCommands: [],
};

export const minMarginX = 16;
export const maxMarginX = 120;
export const minEditorShare = 0.2;
export const maxEditorShare = 0.8;
export const minFontPercent = 50;
export const maxFontPercent = 200;
export const maxRecentPaths = 8;
export const maxLatexRecentCommands = 10;

const viewModes: ViewMode[] = ["editor", "preview", "split"];
const latexSuggestModes: LatexSuggest[] = ["common", "recent"];

/** Keep a side margin inside 16–120 px. Anything else stays at the last valid value. */
export function clampMarginX(value: number, lastValid: number): number {
  if (!Number.isFinite(value) || value < minMarginX || value > maxMarginX) {
    return lastValid;
  }
  return Math.round(value);
}

/** Keep the editor share inside 20–80 %. Anything else stays at the last valid value. */
export function clampEditorShare(value: number, lastValid: number): number {
  if (!Number.isFinite(value) || value < minEditorShare || value > maxEditorShare) {
    return lastValid;
  }
  return value;
}

/** Keep zoom inside 50–200 %. Anything else stays at the last valid value. */
export function clampFontPercent(value: number, lastValid: number): number {
  if (!Number.isFinite(value) || value < minFontPercent || value > maxFontPercent) {
    return lastValid;
  }
  return Math.round(value);
}

/** A known pane mode, or the last valid one. */
export function clampMode(value: unknown, lastValid: ViewMode): ViewMode {
  if (typeof value === "string" && viewModes.includes(value as ViewMode)) {
    return value as ViewMode;
  }
  return lastValid;
}

/** A known KaTeX menu mode, or the default. */
export function clampLatexSuggest(value: unknown): LatexSuggest {
  if (typeof value === "string" && latexSuggestModes.includes(value as LatexSuggest)) {
    return value as LatexSuggest;
  }
  return defaultSettings.latexSuggest;
}

/** Unique command names, newest first, at most ten. */
export function normalizeLatexRecentCommands(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seen = new Set<string>();
  const commands: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") {
      continue;
    }
    const command = item.trim();
    if (!command.startsWith("\\") || command.length < 2) {
      continue;
    }
    if (seen.has(command)) {
      continue;
    }
    seen.add(command);
    commands.push(command);
    if (commands.length === maxLatexRecentCommands) {
      break;
    }
  }
  return commands;
}

/** Put this command first in the recent KaTeX list. */
export function rememberLatexRecent(commands: string[], command: string): string[] {
  return normalizeLatexRecentCommands([command, ...commands]);
}

/** Unique paths, newest first, at most eight. */
export function normalizeRecentPaths(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seen = new Set<string>();
  const paths: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") {
      continue;
    }
    const path = item.trim();
    if (!path) {
      continue;
    }
    const key = path.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    paths.push(path);
    if (paths.length === maxRecentPaths) {
      break;
    }
  }
  return paths;
}

/** Put this path first in the recent list. */
export function rememberRecent(paths: string[], path: string): string[] {
  return normalizeRecentPaths([path, ...paths]);
}

/** Folder that holds this file. Empty when the path has no folder. */
export function folderOf(path: string): string {
  const trimmed = path.trim();
  const slash = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  if (slash < 0) {
    return "";
  }
  if (slash === 0) {
    return trimmed.slice(0, 1);
  }
  if (slash === 2 && trimmed.charAt(1) === ":") {
    return trimmed.slice(0, 3);
  }
  return trimmed.slice(0, slash);
}

/** Keep a saved folder path. Anything else is empty. */
export function normalizeLastFolder(raw: unknown): string {
  if (typeof raw !== "string") {
    return "";
  }
  return raw.trim();
}

/** Drop one path from the recent list. */
export function forgetRecent(paths: string[], path: string): string[] {
  const key = path.toLowerCase();
  return paths.filter((item) => item.toLowerCase() !== key);
}

/** Words in the note, split on whitespace. */
export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) {
    return 0;
  }
  return trimmed.split(/\s+/).length;
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  if (typeof value === "boolean") {
    return value;
  }
  return fallback;
}

/** Fill a missing or broken file from the defaults. */
export function normalizeSettings(raw: Partial<SettingsFile> | null | undefined): SettingsFile {
  const source = raw ?? {};
  return {
    marginX: clampMarginX(Number(source.marginX), defaultSettings.marginX),
    autosave: asBoolean(source.autosave, defaultSettings.autosave),
    lineWrap: asBoolean(source.lineWrap, defaultSettings.lineWrap),
    wordCount: asBoolean(source.wordCount, defaultSettings.wordCount),
    spellcheck: asBoolean(source.spellcheck, defaultSettings.spellcheck),
    mode: clampMode(source.mode, defaultSettings.mode),
    editorShare: clampEditorShare(Number(source.editorShare), defaultSettings.editorShare),
    syncScroll: asBoolean(source.syncScroll, defaultSettings.syncScroll),
    numberHeadings: asBoolean(source.numberHeadings, defaultSettings.numberHeadings),
    fontPercent: clampFontPercent(Number(source.fontPercent), defaultSettings.fontPercent),
    recentPaths: normalizeRecentPaths(source.recentPaths),
    lastFolder: normalizeLastFolder(source.lastFolder),
    latexSuggest: clampLatexSuggest(source.latexSuggest),
    latexRecentCommands: normalizeLatexRecentCommands(source.latexRecentCommands),
  };
}

/** Saved settings. Outside the app this is the default file. */
export function loadSettings(): Promise<SettingsFile> {
  if (!inApp()) {
    return Promise.resolve({
      ...defaultSettings,
      recentPaths: [],
      lastFolder: "",
      latexRecentCommands: [],
    });
  }
  return invoke<SettingsFile>("load_settings").then((file) => normalizeSettings(file));
}

/** Write the whole file. */
export function saveSettings(file: SettingsFile): Promise<void> {
  if (!inApp()) {
    return Promise.resolve();
  }
  return invoke("save_settings", { settings: normalizeSettings(file) });
}

/** Fail at startup in dev if the default or the clamp drifts. */
function checkSettings(): void {
  if (defaultSettings.marginX !== 56) {
    throw new Error("settings failed: default margin");
  }
  if (clampMarginX(56, 40) !== 56) {
    throw new Error("settings failed: a valid margin should stay");
  }
  if (clampMarginX(8, 40) !== 40) {
    throw new Error("settings failed: a margin below 16 should keep the last valid value");
  }
  if (clampMarginX(200, 40) !== 40) {
    throw new Error("settings failed: a margin above 120 should keep the last valid value");
  }
  if (clampMarginX(Number("nope"), 40) !== 40) {
    throw new Error("settings failed: a non-numeric margin should keep the last valid value");
  }
  if (normalizeSettings({}).marginX !== 56) {
    throw new Error("settings failed: a missing margin should be the default");
  }
  if (normalizeSettings({ marginX: 72 }).marginX !== 72) {
    throw new Error("settings failed: an old file should keep its margin");
  }
  if (normalizeSettings({}).autosave !== false) {
    throw new Error("settings failed: autosave starts off");
  }
  if (normalizeSettings({}).lineWrap !== true) {
    throw new Error("settings failed: line wrap starts on");
  }
  if (normalizeSettings({}).spellcheck !== false) {
    throw new Error("settings failed: spellcheck starts off");
  }
  if (clampMode("nope", "split") !== "split") {
    throw new Error("settings failed: an unknown mode should keep the last valid value");
  }
  if (clampEditorShare(0.1, 0.5) !== 0.5) {
    throw new Error("settings failed: a share below 0.2 should keep the last valid value");
  }
  if (clampFontPercent(40, 100) !== 100) {
    throw new Error("settings failed: a zoom below 50 should keep the last valid value");
  }
  const recents = normalizeRecentPaths(["A.md", "a.md", "B.md", 1, ""]);
  if (recents.length !== 2 || recents[0] !== "A.md" || recents[1] !== "B.md") {
    throw new Error("settings failed: recents should drop duplicates and junk");
  }
  if (rememberRecent(["B.md"], "A.md")[0] !== "A.md") {
    throw new Error("settings failed: a remembered path should come first");
  }
  if (folderOf("C:\\Notes\\a.md") !== "C:\\Notes" || folderOf("/tmp/a.md") !== "/tmp") {
    throw new Error("settings failed: folder of a path");
  }
  if (normalizeSettings({}).lastFolder !== "") {
    throw new Error("settings failed: last folder starts empty");
  }
  if (countWords("  one two  ") !== 2) {
    throw new Error("settings failed: word count");
  }
  if (countWords("   ") !== 0) {
    throw new Error("settings failed: blank text has no words");
  }
  if (normalizeSettings({}).latexSuggest !== "common") {
    throw new Error("settings failed: KaTeX suggestions start with the common commands");
  }
  if (clampLatexSuggest("nope") !== "common") {
    throw new Error("settings failed: an unknown KaTeX menu mode should be the default");
  }
  const latexRecents = normalizeLatexRecentCommands(["\\frac", "\\frac", "frac", 1, ""]);
  if (latexRecents.length !== 1 || latexRecents[0] !== "\\frac") {
    throw new Error("settings failed: KaTeX recents should drop duplicates and junk");
  }
  if (rememberLatexRecent(["\\sqrt"], "\\frac")[0] !== "\\frac") {
    throw new Error("settings failed: a remembered KaTeX command should come first");
  }
}

if (import.meta.env.DEV) {
  checkSettings();
}
