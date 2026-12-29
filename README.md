# Latebra

Desktop Markdown editor. Write the source on one side; the HTML updates on the other as you type. It is for local `.md` notes.

The GitHub release includes the Windows and Linux installers.

## What it does

- Create, open, and save `.md`, `.markdown`, and `.txt`.
- Drop those files onto the window to open them.
- After installing, open those files with a double click or Open with. The system still chooses the default app.
- Several notes open in tabs.
- Editor, preview, and split modes, with an adjustable editor width.
- Live preview, with code highlighting, task checkboxes, LaTeX formulas, `==underline==` markup, charts in a `chart` block, and https or local raster images beside the note.
- Sync scroll: in split mode, the editor moves the preview.
- Number headings in the preview.
- Light, dark, Obsidian, and Latebra themes, plus custom themes.
- Interface in English, Spanish, and French.
- Optional spell check in the editor, following the interface language. It starts off.
- Zoom the editor and the preview with `Ctrl +`, `Ctrl -`, and `Ctrl 0`.
- Export PDF, with a dialog for header, footer, margins, and page numbers.
- Warn if there are unsaved changes.

File shortcuts: `Ctrl+N`, `Ctrl+O`, `Ctrl+S`, `Ctrl+Shift+S`. `Ctrl+W` closes the tab. `Ctrl+F` finds in the note, `Ctrl+H` replaces, and `F3` goes to the next match. `Alt` with the up or down arrow moves the line or the paragraph.

## Start

You need Node.js, Yarn, Rust, and, on Windows, WebView2.

```bash
yarn
yarn tauri dev
```

## Installer

```bash
yarn tauri build
```

The Windows NSIS installer is written to `src-tauri/target/release/bundle/nsis/` and the MSI to `src-tauri/target/release/bundle/msi/`. On Linux, the `.deb`, the AppImage, the `.rpm`, and the Arch package are written under `src-tauri/target/release/bundle/`.

When the version on `main` changes, GitHub Actions publishes the release with those installers.

## Version

Change it only in `src-tauri/tauri.conf.json`. The build copies that number to `package.json` and to `src-tauri/Cargo.toml`. The app status bar reads `package.json`.

## License

This project is licensed under the MIT License. See [LICENSE.md](LICENSE.md).

---

# Latebra

Editor de Markdown para el escritorio. A un lado se escribe la fuente; al otro se ve el HTML al momento. Sirve para notas locales en `.md`.

La release de GitHub incluye los instaladores de Windows y de Linux.

## Qué hace

- Crear, abrir y guardar `.md`, `.markdown` y `.txt`.
- Arrastrar esos ficheros a la ventana para abrirlos.
- Tras instalar, abrir esos ficheros con doble clic o Abrir con. El predeterminado lo sigue eligiendo el sistema.
- Varias notas abiertas en pestañas.
- Modos editor, preview y split, con el ancho del editor ajustable.
- Vista previa en vivo, con resaltado de código, casillas de tareas, fórmulas LaTeX, subrayado `==así==`, gráficos en un bloque `chart` e imágenes https o raster locales junto a la nota.
- Sync scroll: en split, el editor mueve la preview.
- Numerar títulos en la preview.
- Temas claro, oscuro, Obsidian y Latebra, más temas propios.
- Interfaz en inglés, español y francés.
- Corrector opcional en el editor, con el idioma de la interfaz. Empieza apagado.
- Zoom del editor y de la preview con `Ctrl +`, `Ctrl -` y `Ctrl 0`.
- Exportar PDF, con diálogo de encabezado, pie, márgenes y número de página.
- Aviso si hay cambios sin guardar.

Atajos de archivo: `Ctrl+N`, `Ctrl+O`, `Ctrl+S`, `Ctrl+Shift+S`. `Ctrl+W` cierra la pestaña. `Ctrl+F` busca en la nota, `Ctrl+H` reemplaza y `F3` va a la siguiente coincidencia. `Alt` con flecha arriba o abajo mueve la línea o el párrafo.

## Arrancar

Hace falta Node.js, Yarn, Rust y, en Windows, WebView2.

```bash
yarn
yarn tauri dev
```

## Instalador

```bash
yarn tauri build
```

El instalador NSIS de Windows sale en `src-tauri/target/release/bundle/nsis/` y el MSI en `src-tauri/target/release/bundle/msi/`. En Linux salen el `.deb`, el AppImage, el `.rpm` y el paquete de Arch dentro de `src-tauri/target/release/bundle/`.

Cuando cambia la versión en `main`, GitHub Actions publica la release con esos instaladores.

## Versión

Cámbiala solo en `src-tauri/tauri.conf.json`. El build copia ese número a `package.json` y a `src-tauri/Cargo.toml`. La barra de estado de la app lee `package.json`.

## Licencia

Este proyecto está bajo la licencia MIT. Ver [LICENSE.md](LICENSE.md).
