import { invoke } from "@tauri-apps/api/core";
import { inApp } from "$lib/files";

/** Saved window settings. More fields can join this file later. */
export type SettingsFile = {
  marginX: number;
};

export const defaultSettings: SettingsFile = {
  marginX: 56,
};

export const minMarginX = 16;
export const maxMarginX = 120;

/** Keep a side margin inside 16–120 px. Anything else stays at the last valid value. */
export function clampMarginX(value: number, lastValid: number): number {
  if (!Number.isFinite(value) || value < minMarginX || value > maxMarginX) {
    return lastValid;
  }
  return Math.round(value);
}

/** Fill a missing or broken file from the defaults. */
export function normalizeSettings(raw: Partial<SettingsFile> | null | undefined): SettingsFile {
  const source = raw ?? {};
  return {
    marginX: clampMarginX(Number(source.marginX), defaultSettings.marginX),
  };
}

/** Saved settings. Outside the app this is the default file. */
export function loadSettings(): Promise<SettingsFile> {
  if (!inApp()) {
    return Promise.resolve({ ...defaultSettings });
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
}

if (import.meta.env.DEV) {
  checkSettings();
}
