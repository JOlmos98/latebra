import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import { drawSelection, EditorView, keymap } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { moveLinesDown, moveLinesUp } from "./move-lines";

/** The notebook from the product sketch. Opening it is not an edit. */
export const sampleNote = `# Mi cuaderno

Un lugar donde organizar mis ideas.

## Tareas

- [x] Crear Latebra
- [ ] Aprender Rust
- [ ] Leer 20 páginas

Texto en **negrita**, *cursiva*, ~~tachado~~ y ==subrayado==.

Código en línea: \`Ctrl+S\`.

\`\`\`js
console.log("hola");
\`\`\`

| Día | Páginas |
| --- | ---: |
| Lunes | 12 |
| Martes | 19 |

[Markdown](https://commonmark.org/)

La fórmula $E = mc^2$.

\`\`\`chart
{
  "type": "bar",
  "data": {
    "labels": ["Lunes", "Martes", "Miércoles"],
    "datasets": [{ "label": "Páginas", "data": [12, 19, 8] }]
  }
}
\`\`\`

## Reflexiones

> La vida es aquello que hacemos de ella.
`;

/**
Classes only. Colors live in app.css so a theme change does not rebuild the editor.
*/
const markdownHighlight = HighlightStyle.define([
  { tag: tags.heading1, class: "cm-heading cm-h1" },
  { tag: tags.heading2, class: "cm-heading cm-h2" },
  { tag: tags.heading3, class: "cm-heading" },
  { tag: tags.heading4, class: "cm-heading" },
  { tag: tags.heading5, class: "cm-heading" },
  { tag: tags.heading6, class: "cm-heading" },
  { tag: tags.emphasis, class: "cm-emphasis" },
  { tag: tags.strong, class: "cm-strong" },
  { tag: tags.quote, class: "cm-quote" },
  { tag: tags.monospace, class: "cm-code" },
  { tag: tags.link, class: "cm-link" },
  { tag: tags.url, class: "cm-link" },
  { tag: tags.processingInstruction, class: "cm-mark" },
]);

/** Shift-Alt copies a line in the default keymap. Swallow that chord. */
function leaveLine(): boolean {
  return true;
}

/** Line wrap can change without rebuilding the rest of the editor. */
const wrapCompartment = new Compartment();

/** Whether new editor states wrap long lines. Settings start this on. */
let lineWrapOn = true;

/** The wrap extension for the current setting. Empty means long lines stay long. */
function wrapExtension(): Extension {
  if (lineWrapOn) {
    return EditorView.lineWrapping;
  }
  return [];
}

/** Remember wrap for the next editor state. */
export function setLineWrap(on: boolean): void {
  lineWrapOn = on;
}

/** Turn wrap on or off in a live editor. */
export function applyLineWrap(view: EditorView, on: boolean): void {
  lineWrapOn = on;
  view.dispatch({
    effects: wrapCompartment.reconfigure(wrapExtension()),
  });
}

/** Turn wrap on or off in a saved tab state. */
export function applyLineWrapToState(state: EditorState, on: boolean): EditorState {
  lineWrapOn = on;
  return state.update({
    effects: wrapCompartment.reconfigure(wrapExtension()),
  }).state;
}

/** Extensions shared by a fresh editor and a replaced document. */
function editorExtensions(onChange: (text: string) => void): Extension[] {
  return [
    wrapCompartment.of(wrapExtension()),
    drawSelection(),
    history(),
    keymap.of([
      { key: "Alt-ArrowUp", run: moveLinesUp, preventDefault: true },
      { key: "Alt-ArrowDown", run: moveLinesDown, preventDefault: true },
      { key: "Shift-Alt-ArrowUp", run: leaveLine, preventDefault: true },
      { key: "Shift-Alt-ArrowDown", run: leaveLine, preventDefault: true },
      ...defaultKeymap,
      ...historyKeymap,
      indentWithTab,
    ]),
    markdown({ base: markdownLanguage }),
    syntaxHighlighting(markdownHighlight),
    EditorView.contentAttributes.of({ "aria-label": "Markdown" }),
    EditorView.updateListener.of((update) => {
      if (!update.docChanged) {
        return;
      }
      onChange(update.state.doc.toString());
    }),
  ];
}

/**
Open a Markdown editor in parent.
onChange receives the whole document after each edit.
*/
export function mountEditor(
  parent: HTMLElement,
  text: string,
  onChange: (text: string) => void,
): EditorView {
  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc: text,
      extensions: editorExtensions(onChange),
    }),
  });

  return view;
}

/** Fresh editor state for a tab that has not been shown yet. */
export function createEditorState(text: string, onChange: (text: string) => void): EditorState {
  return EditorState.create({
    doc: text,
    extensions: editorExtensions(onChange),
  });
}

/** Put a saved tab state back in the editor. Undo and the cursor come with it. */
export function showEditorState(view: EditorView, state: EditorState): void {
  view.setState(state);
}

/**
Replace the open note.
Undo starts over, so the previous file cannot be undone into this one.
*/
export function replaceDocument(
  view: EditorView,
  text: string,
  onChange: (text: string) => void,
): void {
  view.setState(createEditorState(text, onChange));
}
