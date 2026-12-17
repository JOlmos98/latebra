# Latebra

App de escritorio ligerísima para escribir Markdown y ver el HTML al momento. La referencia de producto es [Markdown Live Preview](https://markdownlivepreview.com/): dos paneles (fuente a un lado, vista previa al otro), poco cromo, y el render se actualiza mientras se escribe.

Latebra es esa experiencia en el escritorio, con archivos locales. No es un sustituto de Obsidian. Primero un editor que apetezca usar a diario; lo demás entra cuando haga falta.

## Dónde está cada cosa

- `AGENT/CONTEXTO.md` — stack, diseño del MVP y lo que queda fuera. Decisión de stack: Tauri 2 + SvelteKit (estático) + TypeScript, Tailwind, CodeMirror 6, markdown-it, DOMPurify, highlight.js. Sin servidor Node, sin base de datos.
- `AGENT/ponytail.md` — cómo escribir el código. La versión más simple que una persona pueda leer. La legibilidad manda sobre reducir líneas. Sin trucos de lenguaje densos.

## MVP (según AGENT/CONTEXTO.md)

- Crear, abrir y guardar `.md`.
- Editor con resaltado y vista previa en vivo.
- Paneles redimensionables. Modos editor, lectura y dividido.
- Atajos `Ctrl+S`, `Ctrl+O`, `Ctrl+N`. Aviso de cambios sin guardar.
- Tema claro y oscuro.
- Build para Windows y Linux.

Fuera del MVP, hasta que se pida: explorador de carpetas, pestañas, autoguardado, búsqueda global, wikilinks, backlinks, Mermaid, LaTeX, comandos y extensiones.

## Estado

El repo parte de la plantilla Tauri + SvelteKit. Esta nota fija la intención del producto. El código de la app se escribe cuando se pida.
