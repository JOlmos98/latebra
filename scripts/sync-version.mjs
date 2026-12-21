import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Version that Tauri stamps on the installer. Edit it only in tauri.conf.json. */
function readTauriVersion() {
  const conf = JSON.parse(readFileSync(join(root, "src-tauri", "tauri.conf.json"), "utf8"));
  if (typeof conf.version !== "string" || conf.version.trim() === "") {
    throw new Error("src-tauri/tauri.conf.json has no version");
  }
  return conf.version;
}

/** Keep the status-bar version in step with Tauri. Leave the file alone when it already matches. */
function syncPackageJson(version) {
  const path = join(root, "package.json");
  const text = readFileSync(path, "utf8");
  const pkg = JSON.parse(text);
  if (pkg.version === version) {
    return;
  }
  const next = text.replace(/"version":\s*"[^"]*"/, `"version": "${version}"`);
  if (next === text) {
    throw new Error("package.json version field not found");
  }
  writeFileSync(path, next);
}

/** Keep the crate version in step with Tauri. Only the [package] line starts with version. */
function syncCargoToml(version) {
  const path = join(root, "src-tauri", "Cargo.toml");
  const text = readFileSync(path, "utf8");
  const match = text.match(/^version = "([^"]*)"/m);
  if (!match) {
    throw new Error("Cargo.toml package version not found");
  }
  if (match[1] === version) {
    return;
  }
  writeFileSync(path, text.replace(/^version = "[^"]*"/m, `version = "${version}"`));
}

const version = readTauriVersion();
syncPackageJson(version);
syncCargoToml(version);
