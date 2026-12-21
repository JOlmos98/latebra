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