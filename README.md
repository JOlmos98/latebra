# Latebra

Editor de Markdown para el escritorio. A un lado se escribe la fuente; al otro se ve el HTML al momento. Sirve para notas locales en `.md`.

La release de GitHub incluye los instaladores de Windows y de Linux.

## Qué hace

- Crear, abrir y guardar `.md`, `.markdown` y `.txt`.
- Varias notas abiertas en pestañas.
- Modos editor, preview y split, con el ancho del editor ajustable.
- Vista previa en vivo, con resaltado de código, casillas de tareas, fórmulas LaTeX, subrayado `==así==` y gráficos en un bloque `chart`.
- Sync scroll: en split, el editor mueve la preview.
- Numerar títulos en la preview.
- Temas claro, oscuro y Latebra, más temas propios.
- Interfaz en inglés, español y francés.
- Zoom del editor y de la preview con `Ctrl +`, `Ctrl -` y `Ctrl 0`.
- Exportar PDF, con diálogo de encabezado, pie, márgenes y número de página.
- Aviso si hay cambios sin guardar.

Atajos de archivo: `Ctrl+N`, `Ctrl+O`, `Ctrl+S`. `Ctrl+W` cierra la pestaña. `Alt` con flecha arriba o abajo mueve la línea o el párrafo.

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

Cuando cambia la versión en `main`, GitHub Actions deja un borrador de release con esos instaladores.

## Versión

Cámbiala solo en `src-tauri/tauri.conf.json`. El build copia ese número a `package.json` y a `src-tauri/Cargo.toml`. La barra de estado de la app lee `package.json`.
