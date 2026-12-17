Ocho pasos, en este orden. Cada uno se puede cerrar y probar antes de pasar al siguiente. Svelte pinta la pantalla. Rust abre, guarda y recuerda. El CSS queda en ficheros que se leen de arriba abajo.

La web de referencia aporta la barra (Abrir, Copiar, Exportar PDF, Restablecer, Sync scroll y tema), la preview en vivo y el scroll sincronizado opcional: al bajar el editor, la preview sigue. El sentido inverso no está en esa web, así que no entra. Del escritorio salen archivos, el diálogo de cambios sin guardar, el menú nativo y los temas propios.

1. **Cáscara de la ventana.** Se quita la pantalla de saludo y queda la app vacía pero ya con su forma: barra de botones, dos paneles, barra de estado y los tres modos (editor, lectura, dividido), partido al arrancar. El CSS propio define las variables de claro y oscuro, con un conmutador en memoria para poder ver los dos. Hecho cuando la ventana se reconoce como Latebra y los modos enseñan u ocultan paneles, todavía sin editor de verdad.

2. **Editor.** CodeMirror 6 con resaltado de Markdown, en un estado simple: texto, ruta y si hay cambios. Escribir, deshacer y seleccionar funcionan con lo que trae el editor. Hecho cuando se puede escribir un documento largo y el modo lectura oculta ese panel.

3. **Preview en vivo.** `markdown-it` con tablas, tachado y tareas, HTML saneado con DOMPurify, y highlight.js solo en los bloques de código. Se actualiza con un pequeño retardo al escribir. Los enlaces `http` se abren fuera. Las imágenes `https` se ven. El CSS de la preview, escrito por nosotros y fácil de leer, cubre títulos, listas, tareas, citas, código, tablas y reglas. Hecho cuando el texto del boceto (tareas incluidas) se lee bien en claro y en oscuro.

4. **Sync scroll, opcional.** Un interruptor en la barra, activado al arrancar, como en la web. Con él encendido, el scroll del editor mueve la preview hasta el bloque que corresponde a la línea superior. Hecho cuando se puede apagar y cada panel vuelve a moverse por su cuenta.

5. **Archivos, en Rust.** Comandos legibles para elegir, leer y escribir UTF-8, y para preguntar Guardar / Descartar / Cancelar. Nuevo, Abrir, Guardar y Guardar como. El primer guardado de un archivo sin ruta abre Guardar como. Lo mismo pregunta antes de Nuevo, Abrir, Restablecer o cerrar la ventana si hay cambios. Menú nativo Archivo y los mismos botones en la barra. Atajos Ctrl+N, Ctrl+O y Ctrl+S. Hecho cuando se puede cerrar a mitad de una frase, volver a abrir y encontrar el archivo intacto.

6. **El resto de la barra de la web.** Copiar el Markdown, Restablecer al texto de ejemplo (pasando por el diálogo del paso 5) y Exportar PDF de solo la preview. La barra de estado muestra el nombre, si está guardado y UTF-8. El título de la ventana lleva el nombre del archivo. Hecho cuando esos tres botones hacen lo mismo que en la web, con archivos de verdad.

7. **Temas, en Rust y en Svelte.** Claro y oscuro vienen de serie y no se borran. Se pueden crear otros: un puñado de variables (fondos de app, editor y preview, texto, texto secundario, acento, bordes y fuente), con selector de color y un campo que acepta hex o `rgb()`. Rust guarda un fichero de texto legible en la carpeta de configuración de la app, con los temas y cuál estaba activo. Al abrir, se aplica ese. Si ya no existe, se usa el tema del sistema, claro u oscuro. Hecho cuando un tema propio sobrevive al cierre, y al borrar ese fichero a mano la app arranca igual con el tema del sistema.

8. **Recorrido de cierre.** Un pase por el flujo entero: escribir, ver la preview, sincronizar el scroll, copiar, exportar, guardar, cerrar con cambios, reabrir, cambiar de tema y arrancar sin el tema que había. Se corrige lo que no cuadre. Hecho cuando ese recorrido se completa en Windows sin perder texto.

Siguen fuera: imágenes y enlaces a archivos locales, explorador, pestañas, autoguardado, búsqueda, wikilinks, Mermaid, LaTeX y el binario de Linux en esta máquina.