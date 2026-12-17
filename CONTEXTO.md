**TL;DR:** Para Latebra, me parece mucho más sensato empezar con **SvelteKit + Tauri 2**. Tendrás un editor funcional rápidamente, sin sacrificar demasiado rendimiento ni complicar innecesariamente su desarrollo.

## **Stack que utilizaría**

| Tecnología             | Función                         |
| ---------------------- | ------------------------------- |
| Tauri 2                | Aplicación de escritorio        |
| SvelteKit + TypeScript | Frontend                        |
| Tailwind CSS 4         | Estilos                         |
| CodeMirror 6           | Editor de Markdown              |
| markdown-it            | Renderizado Markdown            |
| DOMPurify              | Sanitización del HTML           |
| highlight.js           | Resaltado de código             |
| Tauri FS               | Lectura y escritura de archivos |
| Tauri Dialog           | Diálogos nativos                |

## **Diseño inicial de Latebra**

**Latebra**

Notas.md

Archivo　 Editar　 Ver

EDITOR



# **Mi cuaderno**



Un lugar donde organizar mis ideas.



## **Tareas**



\- [x] Crear Latebra\
\- [ ] Aprender Rust\
\- [ ] Leer 20 páginas



## **Reflexiones**



\> La vida es aquello que hacemos de ella.

VISTA PREVIA

# **Mi cuaderno**

Un lugar donde organizar mis ideas.

## **Tareas**

Crear Latebra

Aprender Rust

Leer 20 páginas

## **Reflexiones**

*La vida es aquello que hacemos de ella.*

&#x20;GuardadoMarkdown · UTF-8

## **Alcance del MVP**

- Crear, abrir y guardar archivos `.md`.
- Editor con resaltado de sintaxis.
- Vista previa en tiempo real.
- Paneles redimensionables.
- Modo editor, modo lectura y modo dividido.
- Atajos de teclado (`Ctrl+S`, `Ctrl+O`, `Ctrl+N`).
- Aviso de cambios sin guardar.
- Tema oscuro y claro.
- Compilación para Windows y Linux.

**Estimación personal: entre 4 y 8 horas efectivas**, contando el pulido básico y ayudándote de Codex.

## **Lo que dejaría para futuras versiones**

- Explorador de directorios.
- Pestañas de archivos.
- Autoguardado configurable.
- Búsqueda global.
- Enlaces internos `[[wikilinks]]`.
- Backlinks.
- Renderizado de Mermaid y LaTeX.
- Comandos y extensiones.

## **Consideraciones de rendimiento**

No asumiría las cifras de RAM, CPU y arranque que te ha dado Gemini como garantías. Son estimaciones que requieren mediciones reales, especialmente contabilizando todos los procesos del WebView.

Para mantener Latebra ligero desde el principio:

- Evitar SSR, servidores Node.js y bases de datos innecesarias.
- Utilizar `adapter-static` de SvelteKit.
- Mantener un debounce de 100–200 ms para renderizar Markdown.
- No realizar operaciones de disco con cada pulsación.
- Evaluar las dependencias antes de incorporarlas.

Mi recomendación es **no intentar construir un sustituto de Obsidian todavía**. Construye primero un editor de Markdown que realmente te guste utilizar y, conforme lo uses diariamente, incorpora las funcionalidades que eches de menos.

Latebra puede crecer orgánicamente sin convertirse desde el primer día en otro proyecto gigantesco que mantener.

*Modelo: GPT-6.2.*