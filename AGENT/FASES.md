Hoy **Exportar PDF** rellena `.print-sheet` y llama a `window.print()`. El papel sale en claro, a 16 mm, sin encabezado, pie ni número. **Number headings** de la barra también numera esa hoja. Los temas van a `themes.json`; el idioma ya está en inglés, español y francés.

## Decisiones cerradas

### Flujo de exportación

- **Exportar PDF** abre un diálogo de Latebra con todas las opciones y un botón para imprimir.
- Al confirmar, se abre el diálogo del sistema (`window.print()`).
- En el diálogo de Latebra hay un aviso: dejar los márgenes del sistema y apagar sus encabezados y pies.
- Encabezado, pie y número de página se pintan en los márgenes CSS `@page` (`@top-*`, `@bottom-*`, `counter(page)`, `counter(pages)`).
- **Imprimir** guarda las opciones en disco. **Cancelar** cierra el diálogo y deja las opciones como estaban.
- Las opciones viven en un fichero junto a `themes.json`, con el mismo patrón de carga, guardado temporal y reemplazo.
- El nombre del documento del diálogo no se guarda. Cada exportación parte de la nota abierta.

### Aspecto por defecto

- Fondo blanco y texto `#1c1c1c`, fijos. El PDF no usa el tema oscuro ni Latebra como papel.
- Encabezados `#1c1c1c` hasta que se cambie su color.
- Encabezado, pie y número de página apagados.
- Numeración de títulos del PDF apagada.
- Casillas y bloques de código visibles.
- Si el número está activo, también sale en la primera página.
- Papel A4. Margen 20 mm. Cuerpo 12 pt.
- Familia tipográfica del tema activo. En Light, Dark, Obsidian y Latebra eso es Segoe UI; en un tema propio, la fuente de ese tema.
- El zoom de pantalla (Ctrl +, −, 0) sigue fuera del PDF.

### Color y títulos

- Solo se configura el color de `h1`–`h6`. Ese color pinta también el número `1.` / `1.1.`.
- Enlaces, citas, casillas, bordes y código siguen el aspecto claro actual de `:root`.
- El diálogo PDF tiene su propio interruptor de numerar títulos, independiente del botón de la barra. El botón de la barra solo afecta a la preview.
- El formato de numeración es el de la preview: `h1` sin número y reinicia la cuenta; `h2` = `1.`; `h3` = `1.1.`; un nivel saltado deja el hueco en 0.

### Encabezado, pie y nombre

- Encabezado: vacío, nombre del documento, primer título de cualquier nivel (`h1`–`h6`), o texto libre.
- Si el origen es el primer título y la nota no tiene ninguno, el encabezado queda vacío.
- En el diálogo hay un campo para corregir el nombre antes de imprimir. Se muestra sin `.md`.
- Si la nota no tiene archivo, el valor de partida es `Untitled` / `Sin título` / `Sans titre`, según el idioma.
- Ese campo solo alimenta el encabezado cuando el origen es el nombre del documento. No renombra el `.md` ni cambia el título de la ventana.
- Pie: un texto libre. Vacío = sin pie.

### Número de página

- Seis sitios: izquierda, centro o derecha, arriba o abajo.
- El texto del encabezado o del pie se queda en el centro de su margen. Si el número pide ese mismo hueco, el número ocupa el lado elegido y el texto pasa al centro.
- Formatos: `1`, `1 / 8`, o la forma con palabra según el idioma: `Page 1` en inglés, `Página 1` en español, `Page 1` en francés. Por defecto `1`.
- Interruptor para ocultar encabezado y pie en la primera página.
- Interruptor para mostrar u ocultar el número en la primera página.
- La primera página del PDF es la portada. El texto de la nota empieza en esa misma hoja. No hay una hoja de portada aparte.

### Márgenes, tamaño y contenido

- Margen configurable entre 10 mm y 30 mm. Por defecto 20 mm. Un valor fuera de rango vuelve al último válido.
- Si hay encabezado o pie, el margen vertical crece lo justo para que quepa el texto del margen.
- Tamaño de letra del PDF configurable. Por defecto 12 pt.
- Interruptor para ocultar el recuadro de las casillas y dejar el texto de la tarea.
- Interruptor para ocultar los bloques `pre` y dejar el código en línea.

### Idioma

- El diálogo, el aviso, los botones y el formato `Page` / `Página` siguen el idioma activo: inglés, español o francés.

---

## Fase 1. Diálogo, persistencia y valores por defecto

Objetivo: Exportar PDF deja de imprimir al momento. Abre el diálogo, carga lo guardado y, al imprimir, persiste las opciones. El papel de esta fase puede seguir siendo el de ahora; el aspecto configurable entra en las fases 2 y 3.

**Fichero de opciones.** Mismo sitio que los temas: carpeta de configuración de la app, archivo `pdf.json`. Campos: color de encabezados, numerar títulos, origen del encabezado, texto libre del encabezado, texto del pie, número activo, posición del número, formato del número, ocultar encabezado y pie en la primera página, número en la primera página, margen, tamaño de letra, ocultar casillas, ocultar bloques de código. El nombre del documento no entra en el fichero.

**Rust.** Un módulo al estilo de `themes.rs`: `load_pdf` y `save_pdf`, lectura tolerante si el fichero falta o está roto (entonces valen los defaults), escritura a temporal y `rename`. Comandos en `lib.rs`, permisos `allow-load-pdf` y `allow-save-pdf` en `capabilities/default.json`. Un test de ida y vuelta como el de temas.

**Frontend.** `src/lib/pdf.ts` con el tipo, los defaults cerrados arriba, carga y guardado (fuera de Tauri, defaults en memoria), recorte del margen a 10–30 mm, y el nombre de partida: archivo sin `.md`, o `t(lang, "untitled")`. Chequeo de desarrollo: defaults, margen fuera de rango, y quitar `.md`.

**Diálogo.** En `+page.svelte`, Exportar PDF cierra el menú File y abre el diálogo. Al abrir: copia las opciones guardadas a un borrador, rellena el nombre desde la nota, cierra Theme / File / Language. El diálogo muestra todos los controles de las decisiones cerradas, aunque el papel aún no los use. Textos nuevos en `en`, `es` y `fr` de `i18n.ts`. Cancelar y Escape descartan el borrador. Imprimir valida el margen, guarda el borrador, cierra el diálogo y sigue el `exportPdf()` actual.

**Hecho cuando:** Exportar PDF abre el diálogo; Cancelar no imprime ni cambia lo guardado; Imprimir guarda y abre el diálogo del sistema; al reabrir Latebra, las opciones siguen; el nombre sale sin `.md` y no se recuerda entre notas; el diálogo se lee en los tres idiomas.

---

## Fase 2. Aspecto del cuerpo del PDF

Objetivo: el papel usa las opciones de cuerpo. Encabezado, pie y número siguen para la fase 3.

**Hoja de impresión.** `.print-sheet` deja de copiar solo `numberHeadings` de la barra. Recibe clases y estilos propios: color de encabezados, numeración PDF, ocultar casillas, ocultar bloques, tamaño en pt, familia del tema.

**Color.** Fondo `#fff` y texto `#1c1c1c` se quedan. `h1`–`h6` y sus `::before` de numeración usan el color elegido. El selector de color del diálogo reutiliza el patrón del panel Theme (`parseColor`, campo hex y `input type="color"`).

**Numeración.** La clase `numbered` de la hoja de impresión depende del interruptor del diálogo PDF. El CSS de contadores que ya existe en `.preview.numbered` sigue valiendo.

**Fuente y tamaño.** La familia sale del tema activo (`fontFamily` si es propio; si no, Segoe UI). El cuerpo usa el tamaño del diálogo, 12 pt por defecto. Títulos y código siguen en `em`, así que crecen con ese cuerpo.

**Casillas y código.** Una clase oculta `.task-list-item-checkbox` en la hoja de impresión y deja el texto del `li`. Otra oculta `pre` y deja `code` en línea.

**Margen base.** `@page` pasa de 16 mm fijos a los mm guardados. El extra por encabezado o pie llega en la fase 3.

**Aplicar al imprimir.** Tras rellenar la hoja con el HTML actual, se aplican esas clases y variables y entonces se llama a `window.print()`.

**Hecho cuando:** un PDF por defecto sale en blanco, texto y títulos `#1c1c1c`, 12 pt, margen 20 mm, sin números de título; cambiar el color de títulos se ve en el papel; numerar títulos en el diálogo numera el PDF aunque la barra lo tenga apagado, y al revés; ocultar casillas deja el texto; ocultar código quita los bloques; un tema con fuente propia imprime con esa familia; el zoom de pantalla no cambia el PDF.

---

## Fase 3. Encabezado, pie, número y primera página

Objetivo: el margen de cada hoja lleva el encabezado, el pie y el número según el diálogo, y el aviso del sistema queda visible.

**Textos.** Al imprimir se resuelve el encabezado: vacío; el nombre del campo del diálogo; el primer `h1`–`h6` de la hoja ya renderizada; o el texto libre. El pie es el texto libre. Esos textos se escapan para meterlos en `content` de CSS.

**Hoja `@page` dinámica.** Un `<style>` de impresión se reescribe en cada exportación: tamaño A4, margen en mm, margen vertical extra si hay encabezado o pie, y las cajas `@top-left` / `@top-center` / `@top-right` / `@bottom-left` / `@bottom-center` / `@bottom-right`. El texto de encabezado o pie va al centro de su margen. El número va a la posición elegida. Si coinciden, el número se queda en el lado y el texto pasa al centro.

**Formato del número.** `counter(page)`; `counter(page) " / " counter(pages)`; o la palabra del idioma más `counter(page)` (`Page 1`, `Página 1`, `Page 1`).

**Primera página.** `@page :first` vacía encabezado y pie si ese interruptor está activo. El número de la primera página se pinta o se omite según su propio interruptor. El cuerpo de la nota sigue empezando en esa hoja.

**Aviso.** En el diálogo, el texto que pide dejar los márgenes del sistema y apagar sus encabezados, en los tres idiomas.

**Chequeo de desarrollo.** Resolución del encabezado (vacío, nombre, primer `##`, texto libre, nota sin títulos); hueco del número cuando choca con el centro; margen extra si hay encabezado o pie; cadena del número en `en`, `es` y `fr`.

**Hecho cuando:** un PDF con encabezado por nombre, pie libre y número `Página 1` abajo a la derecha muestra esas tres cosas en cada hoja; el nombre corregido en el diálogo es el que sale; la primera página puede ir sin encabezado y pie, y el número de esa hoja se puede apagar aparte; un margen de 20 mm con encabezado no pisa el texto; el aviso se ve antes de imprimir; Cancelar no deja restos de `@page` de un borrador descartado.

Cuando pidas implementar, se empieza por la fase 1.

Siguen fuera: imágenes y enlaces a archivos locales, explorador, pestañas, autoguardado, búsqueda, wikilinks, Mermaid y el binario de Linux en esta máquina.