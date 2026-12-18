Las seis piezas se pueden hacer y probar por separado. Cada una deja el comportamiento ya cerrado.

## 1. Scroll en los dos sentidos

El editor ya mueve la preview con `scrollTopForLine` y las marcas `data-line` de `src/lib/scroll.ts`. Hay que añadir la función inversa y engancharla al scroll de la preview.

En `scroll.ts`, una función que, dado el `scrollTop` de la preview y los mismos bloques medidos, devuelva la línea de origen. Recorre el camino al revés: dentro de un bloque, la fracción de alto vuelve a una línea; en un hueco entre bloques, cae en la línea en blanco que ya interpola `scrollTopForLine`. Si hay bloques anidados, gana el más pequeño, igual que ahora. El redondeo se ajusta hasta que un viaje de ida y vuelta (línea → scroll → línea) no se desplace. Eso se añade al chequeo de desarrollo que ya vive en ese fichero.

En `+page.svelte`, el listener de scroll de la preview solo actúa con Sync scroll encendido y en modo dividido. Lleva el scroll del editor hasta esa línea, con la misma cuenta de padding que ya usa `editorTopLine`, de forma que la línea quede arriba. El cursor no se toca.

Un candado evita que los dos paneles se persigan: mientras un lado aplica el scroll del otro, el listener del lado que se está moviendo no responde. Cuando el Markdown se vuelve a pintar, sigue mandando el editor, como ahora. Un scroll del usuario en la preview pasa a mandar ella.

Hecho cuando, con Sync scroll y en dividido, bajar la preview mueve el editor, bajar el editor mueve la preview, y el cursor sigue en la frase donde estaba.

## 2. LaTeX con KaTeX en la preview

Una sola dependencia nueva: `katex`, con su CSS y sus fuentes. Sin plugin de markdown-it.

En `src/lib/preview.ts`, dos reglas delante del resto:

- Bloque `$$...$$`, de una o varias líneas. El token guarda el mapa de líneas para que el scroll siga cayendo en esa fórmula. El ejemplo con `aligned` entra por aquí.
- Inline `$...$` en el texto, también dentro de tablas. El `$` de apertura no puede ir seguido de espacio, ni el de cierre precedido de espacio. `$$` no cuenta como inline. Un `\$` se queda en dólar. Lo que está en código en línea o en un bloque vallado no se toca. El bloque `latex` de la chuleta sigue viéndose como código.

KaTeX pinta la fórmula y el HTML se inserta después de DOMPurify. Si pasa antes, el saneado se lleva los `style` con los que KaTeX coloca los símbolos. Una fórmula que KaTeX rechace se sustituye por un `span` rojo con el texto original, y el resto de la nota se renderiza igual. El rojo vive en `app.css` y se lee en claro y en oscuro.

El chequeo de desarrollo de la preview gana cuatro casos: una inline de la chuleta (`$\frac{a}{b}$`), el bloque `aligned`, un `$ x$` que debe seguir siendo texto, y el bloque vallado que debe seguir siendo código.

Hecho cuando la chuleta `AGENT/ejemplo_latex_obsidian.md` se lee en la preview como en Obsidian, en claro y en oscuro, y el editor sigue mostrando los dólares.

## 3. Encabezados numerados en la preview

Solo CSS y un checkbox. El Markdown no se vuelve a procesar.

El checkbox va en la barra, al lado de Sync scroll, con una etiqueta en inglés como el resto de la barra (`Number headings`). Arranca apagado y no se guarda.

Con él activo, el contenedor de la preview y la hoja de impresión llevan la misma clase. Los números salen con contadores:

- `h1` no pinta número y reinicia la cuenta.
- `h2` incrementa el primer número y reinicia lo que cuelga de él. Igual hacia abajo hasta `h6`.
- El texto es `1.` , `1.1.` , `1.1.1.` con el punto al final.
- Un nivel saltado deja el hueco en 0: `##` y luego `####` se leen `1.` y `1.0.1.`
- Al salir de nivel, el padre sigue su propia cuenta: después de `1.1.` un `##` es `2.`

Un encabezado escrito con líneas de subrayado (`===`, `---`) es un `h1` o un `h2` para markdown-it, así que entra en la misma cuenta.

El zoom del punto 5 no usa esta clase. La numeración sí llega al PDF, porque la hoja de impresión es la preview en papel.

Hecho cuando el checkbox apagado deja los títulos como ahora, encendido sigue el recorrido `1.` / `1.1.` / `2.` / `2.1.1.`, un segundo `#` vuelve a empezar en `1.`, y Exportar PDF repite esos números.

## 4. Versión en la barra de estado

La versión se lee de `package.json` (`resolveJsonModule` ya está activo). El título de la ventana se queda en `nombre — Latebra`.

El pie deja de ser una sola frase. A la izquierda sigue `nombre · Saved · UTF-8`. A la derecha, en la misma fila, `0.1.2`, empujado con el hueco flexible que ya permite el flex del `.status`. El color y el tamaño siguen siendo los del pie.

Hecho cuando, con una nota sin guardar y con otra guardada, la versión permanece a la derecha y alineada con UTF-8, y la barra de tareas sigue mostrando solo el nombre y Latebra.

## 5. Tamaño de la fuente del editor y de la preview

Una sola escala para los dos, guardada en memoria. Base 15px, del 50% al 200% en pasos de 10 puntos (50, 60, …, 200). Ctrl y «+» sube, Ctrl y «−» baja, Ctrl y 0 vuelve a 15px. En el tope, la tecla no hace nada. No se guarda al cerrar.

Las teclas cubren el «+» y el «−» del teclado numérico y, en un teclado español, Ctrl+Shift en la tecla del «+». El listener va en la ventana, en captura, con `preventDefault`, también si el foco está en el panel de temas. `zoomHotkeysEnabled` ya nace en false; no hace falta tocarlo. Si aun así el WebView cambiara el zoom de toda la ventana, ese `preventDefault` es el que lo corta.

El tamaño se aplica al scroller de CodeMirror (hoy fijo a 15px en `app.css`) y a la preview de pantalla. Los títulos en `em` crecen con él. La barra, el pie y la hoja de impresión se quedan en 15px. Después de cada cambio se llama a `requestMeasure()` para que el cursor y el scroll del editor no se queden con la medida anterior.

Hecho cuando Ctrl y «+» agrandan solo el texto de los dos paneles, Ctrl y «−» lo reducen, Ctrl y 0 lo devuelve a 15px, y un PDF exportado a mitad de zoom sale al tamaño normal.

## 6. Alt+↑ y Alt+↓ mueven líneas

El atajo vive en el keymap del editor, en `src/lib/editor.ts`. Solo actúa con el foco en el editor.

La selección se extiende a líneas enteras. Si el cursor está al principio de una línea y la selección viene de más arriba, esa línea de abajo no entra en el movimiento. Sin selección, se mueve la línea del cursor. Esas líneas se intercambian con la de encima o la de abajo, y el cursor se queda dentro del bloque movido. Una sola transacción, para que deshacer deshaga el salto entero. En la primera línea, Alt+↑ no hace nada. En la última, Alt+↓ no hace nada.

La cuenta del rango (qué líneas entran y con cuál se cambian) queda en una función pura, con un chequeo de desarrollo: una selección a caballo de dos líneas y el caso del cursor justo al principio de la línea siguiente.

Hecho cuando Alt+↑ y Alt+↓ saltan la línea o el bloque seleccionado, deshacer lo devuelve, y en los bordes del documento la nota no cambia.

Siguen fuera: imágenes y enlaces a archivos locales, explorador, pestañas, autoguardado, búsqueda, wikilinks, Mermaid y el binario de Linux en esta máquina.