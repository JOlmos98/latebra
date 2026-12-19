# Tauri + SvelteKit + TypeScript

This template should help get you started developing with Tauri, SvelteKit and TypeScript in Vite.

## Recommended IDE Setup

[VS Code](https://code.visualstudio.com/) + [Svelte](https://marketplace.visualstudio.com/items?itemName=svelte.svelte-vscode) + [Tauri](https://marketplace.visualstudio.com/items?itemName=tauri-apps.tauri-vscode) + [rust-analyzer](https://marketplace.visualstudio.com/items?itemName=rust-lang.rust-analyzer).

```bash
# To get started run:

  cd latebra
  yarn
  yarn tauri android init

# For Desktop development, run:
  yarn tauri dev

# For Android development, run:
  yarn tauri android dev
```

```bash
cd src-tauri
cargo clean -p latebra --release
cd ..
yarn tauri build
```