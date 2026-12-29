import { invoke } from "@tauri-apps/api/core";
import { inApp } from "$lib/files";

export const lightName = "Light";
export const darkName = "Dark";
export const obsidianName = "Obsidian";
export const latebraName = "Latebra";

export type ThemeColors = {
  bg: string;
  editor: string;
  preview: string;
  text: string;
  muted: string;
  accent: string;
  border: string;
  font: string;
};

export type CustomTheme = ThemeColors & {
  name: string;
};

export type ThemesFile = {
  active: string;
  themes: CustomTheme[];
};

export const colorFields = [
  { key: "bg" },
  { key: "editor" },
  { key: "preview" },
  { key: "text" },
  { key: "muted" },
  { key: "accent" },
  { key: "border" },
] as const;

export type ColorKey = (typeof colorFields)[number]["key"];

/** #RGB, #RRGGBB, or rgb(r, g, b) with channels up to 255. Anything else is null. */
export function parseColor(value: string): string | null {
  const text = value.trim();
  const short = /^#([0-9a-fA-F]{3})$/.exec(text);
  if (short) {
    const digits = short[1]
      .split("")
      .map((digit) => `${digit}${digit}`)
      .join("")
      .toUpperCase();
    return `#${digits}`;
  }

  const hex = /^#([0-9a-fA-F]{6})$/.exec(text);
  if (hex) {
    return `#${hex[1].toUpperCase()}`;
  }

  const rgb = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/.exec(text);
  if (!rgb) {
    return null;
  }
  const channels = [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  if (channels.some((channel) => channel > 255)) {
    return null;
  }
  const digits = channels.map((channel) => channel.toString(16).padStart(2, "0").toUpperCase());
  return `#${digits.join("")}`;
}

/** Dark when the background is in the darker half, so scrollbars follow the page. */
export function colorSchemeFor(hex: string): "light" | "dark" {
  const color = parseColor(hex);
  if (!color) {
    return "light";
  }
  const red = Number.parseInt(color.slice(1, 3), 16);
  const green = Number.parseInt(color.slice(3, 5), 16);
  const blue = Number.parseInt(color.slice(5, 7), 16);
  const luminance = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
  if (luminance < 0.5) {
    return "dark";
  }
  return "light";
}

/** True for Light, Dark, Obsidian, and Latebra, which are not stored in the file. */
export function isBuiltIn(name: string): boolean {
  return name === lightName || name === darkName || name === obsidianName || name === latebraName;
}

/** data-theme value. A custom name uses the custom rules. */
export function themeKind(active: string): "light" | "dark" | "obsidian" | "latebra" | "custom" {
  if (active === darkName) {
    return "dark";
  }
  if (active === lightName) {
    return "light";
  }
  if (active === obsidianName) {
    return "obsidian";
  }
  if (active === latebraName) {
    return "latebra";
  }
  return "custom";
}

/** The saved name, or Dark when that name is gone. */
export function resolvedActive(file: ThemesFile): string {
  if (file.active === "Eye Care") {
    return latebraName;
  }
  if (isBuiltIn(file.active)) {
    return file.active;
  }
  const found = file.themes.some((theme) => theme.name === file.active);
  if (found) {
    return file.active;
  }
  return darkName;
}

/** Custom, then Custom 2, skipping names already used. */
export function nextThemeName(themes: CustomTheme[]): string {
  const taken = new Set(themes.map((theme) => theme.name));
  if (!taken.has("Custom")) {
    return "Custom";
  }
  let number = 2;
  while (taken.has(`Custom ${number}`)) {
    number += 1;
  }
  return `Custom ${number}`;
}

/** The typed family, then Segoe UI. Quotes and breaks are stripped. */
export function fontFamily(name: string): string {
  const clean = name.replace(/["\\;{}]/g, "").trim();
  if (!clean) {
    return '"Segoe UI", sans-serif';
  }
  return `"${clean}", "Segoe UI", sans-serif`;
}

/** Inline variables for a custom theme. Empty when a built-in theme is active. */
export function customStyle(theme: CustomTheme | null): string | undefined {
  if (!theme) {
    return undefined;
  }
  const family = fontFamily(theme.font);
  const scheme = colorSchemeFor(theme.bg);
  return [
    `--bg:${theme.bg}`,
    `--editor-bg:${theme.editor}`,
    `--preview-bg:${theme.preview}`,
    `--text:${theme.text}`,
    `--text-muted:${theme.muted}`,
    `--accent:${theme.accent}`,
    `--border:${theme.border}`,
    `font-family:${family}`,
    `color-scheme:${scheme}`,
  ].join(";");
}

/** Colors on screen, so New starts from the theme you are looking at. */
export function colorsOnScreen(app: Element): ThemeColors {
  const style = getComputedStyle(app);
  return {
    bg: painted(style, "--bg", "--bg"),
    editor: painted(style, "--editor-bg", "--panel"),
    preview: painted(style, "--preview-bg", "--panel"),
    text: painted(style, "--text", "--text"),
    muted: painted(style, "--text-muted", "--text-muted"),
    accent: painted(style, "--accent", "--accent"),
    border: painted(style, "--border", "--border"),
    font: firstFont(style.fontFamily),
  };
}

function painted(style: CSSStyleDeclaration, name: string, fallback: string): string {
  const direct = parseColor(style.getPropertyValue(name));
  if (direct) {
    return direct;
  }
  const other = parseColor(style.getPropertyValue(fallback));
  if (other) {
    return other;
  }
  return "#000000";
}

function firstFont(family: string): string {
  const first = family.split(",")[0] ?? "";
  return first.replaceAll('"', "").trim();
}

/** Saved themes. Outside the app this is empty, and Dark stays. */
export function loadThemes(): Promise<ThemesFile> {
  if (!inApp()) {
    return Promise.resolve({ active: "", themes: [] });
  }
  return invoke<ThemesFile>("load_themes");
}

/** Write the whole file. Built-in names are only stored as the active name. */
export function saveThemes(file: ThemesFile): Promise<void> {
  if (!inApp()) {
    return Promise.resolve();
  }
  return invoke("save_themes", { themes: file });
}

/** Fail at startup in dev if a short hex from the stylesheet is rejected. */
function checkParseColor(): void {
  if (parseColor("#fff") !== "#FFFFFF") {
    throw new Error("parse color failed: #fff should expand to #FFFFFF");
  }
  if (parseColor("#ffffff") !== "#FFFFFF") {
    throw new Error("parse color failed: #ffffff should stay #FFFFFF");
  }
  if (parseColor("rgb(255, 255, 255)") !== "#FFFFFF") {
    throw new Error("parse color failed: rgb(255, 255, 255) should become #FFFFFF");
  }
}

/** Fail at startup in dev if a missing name does not fall back to Dark. */
function checkResolvedActive(): void {
  if (resolvedActive({ active: "", themes: [] }) !== darkName) {
    throw new Error("theme failed: an empty file should be Dark");
  }
  if (resolvedActive({ active: "Gone", themes: [] }) !== darkName) {
    throw new Error("theme failed: a missing name should be Dark");
  }
  if (resolvedActive({ active: lightName, themes: [] }) !== lightName) {
    throw new Error("theme failed: Light should stay Light");
  }
  if (resolvedActive({ active: darkName, themes: [] }) !== darkName) {
    throw new Error("theme failed: Dark should stay Dark");
  }
  const custom: CustomTheme = {
    name: "Custom",
    bg: "#112233",
    editor: "#FFFFFF",
    preview: "#EEEEEE",
    text: "#111111",
    muted: "#666666",
    accent: "#2F5D50",
    border: "#CCCCCC",
    font: "Georgia",
  };
  if (resolvedActive({ active: "Custom", themes: [custom] }) !== "Custom") {
    throw new Error("theme failed: a saved custom theme should stay");
  }
}

if (import.meta.env.DEV) {
  checkParseColor();
  checkResolvedActive();
}
