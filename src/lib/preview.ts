import { convertFileSrc, isTauri } from "@tauri-apps/api/core";
import DOMPurify from "dompurify";
import katex from "katex";
import "katex/dist/katex.min.css";
import hljs from "highlight.js/lib/common";
import MarkdownIt, { type Env, type StateBlock, type StateCore, type StateInline, type Token } from "markdown-it";
import taskLists from "markdown-it-task-lists";
import { parseChart } from "$lib/charts";
import { katexGuide, sampleNote } from "$lib/editor";
import { folderOf } from "$lib/settings";

/** Marks a formula slot. The real KaTeX HTML is written in after DOMPurify. */
const slotOpen = "\uE000";
const slotClose = "\uE001";

/** Marks a chart slot. The canvas HTML is written in after DOMPurify. */
const chartSlotOpen = "\uE002";
const chartSlotClose = "\uE003";

/** The only raw HTML the task-list plugin is allowed to emit. */
const taskCheckbox = '<input class="task-list-item-checkbox"type="checkbox">';
const taskCheckedCheckbox =
  '<input class="task-list-item-checkbox" checked=""type="checkbox">';

/**
Highlight a fenced block when highlight.js knows the language.
An empty return tells markdown-it to escape the block as plain code.
*/
function highlightCode(source: string, language: string): string {
  if (language && hljs.getLanguage(language)) {
    return hljs.highlight(source, { language }).value;
  }
  return "";
}

/** Escape text that must not be treated as HTML. */
function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
Remember the source lines of each block so the preview can follow the editor.
markdown-it's map is [start, end) in 0-based lines. data-line-end is the last
line included, numbered from 1 like CodeMirror.
*/
function rememberSourceLines(md: InstanceType<typeof MarkdownIt>): void {
  md.core.ruler.push("source_lines", (state) => {
    for (const token of state.tokens) {
      if (!token.block || token.nesting === -1 || token.tag === "") {
        continue;
      }
      const map = token.map;
      if (!map) {
        continue;
      }
      const start = map[0] + 1;
      const end = map[1];
      if (end < start) {
        continue;
      }
      token.attrSet("data-line", start);
      token.attrSet("data-line-end", end);
    }
  });
}

/**
A line with no text, or only ">" quote markers.
markdown-it throws these away, so the preview would collapse five of them into one gap.
*/
function isBlankSourceLine(text: string): boolean {
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === " " || char === "\t" || char === ">") {
      continue;
    }
    return false;
  }
  return true;
}

/** Fenced and indented code already show their own empty lines. */
function linesInsideCode(tokens: Token[]): Set<number> {
  const lines = new Set<number>();
  for (const token of tokens) {
    if (token.type !== "fence" && token.type !== "code_block") {
      continue;
    }
    if (!token.map) {
      continue;
    }
    for (let line = token.map[0]; line < token.map[1]; line++) {
      lines.add(line);
    }
  }
  return lines;
}

/** Index of the token that closes the open token at openIndex. */
function closeIndex(tokens: Token[], openIndex: number): number {
  let depth = 0;
  for (let index = openIndex; index < tokens.length; index++) {
    const nesting = tokens[index].nesting;
    if (nesting === 1) {
      depth++;
    } else if (nesting === -1) {
      depth--;
      if (depth === 0) {
        return index;
      }
    }
  }
  return tokens.length;
}

/** Deepest block that covers this source line, such as a list item or a quote. */
function containerAt(tokens: Token[], line: number): Token | null {
  let found: Token | null = null;
  for (const token of tokens) {
    if (token.nesting !== 1 || !token.map) {
      continue;
    }
    const start = token.map[0];
    const end = token.map[1];
    if (line < start || line >= end) {
      continue;
    }
    if (!found || token.level >= found.level) {
      found = token;
    }
  }
  return found;
}

/** Where a blank line sits: before the next sibling that starts further down. */
function insertionIndex(tokens: Token[], line: number, container: Token | null): number {
  let from = 0;
  let to = tokens.length;
  let childLevel = 0;
  if (container) {
    const openAt = tokens.indexOf(container);
    from = openAt + 1;
    to = closeIndex(tokens, openAt);
    childLevel = container.level + 1;
  }

  for (let index = from; index < to; index++) {
    const token = tokens[index];
    if (!token.map || token.nesting === -1 || token.level !== childLevel) {
      continue;
    }
    if (token.map[0] > line) {
      return index;
    }
  }
  return to;
}

function blankLineToken(state: StateCore, line: number, container: Token | null): Token {
  const insideList = container !== null && (container.tag === "ul" || container.tag === "ol");
  const tag = insideList ? "li" : "div";
  const token = new state.Token("blank_line", tag, 0);
  token.block = true;
  token.level = container ? container.level + 1 : 0;
  token.map = [line, line + 1];
  token.attrSet("class", "blank-line");
  return token;
}

function tokensWithBlankLines(tokens: Token[], inserted: Map<number, Token[]>): Token[] {
  const next: Token[] = [];
  for (let index = 0; index <= tokens.length; index++) {
    const extra = inserted.get(index);
    if (extra) {
      for (const token of extra) {
        next.push(token);
      }
    }
    if (index < tokens.length) {
      next.push(tokens[index]);
    }
  }
  return next;
}

/**
Put each blank source line back into the token stream.
markdown-it keeps a single paragraph break and drops the rest.
*/
function preserveBlankLines(md: InstanceType<typeof MarkdownIt>): void {
  md.core.ruler.push("blank_lines", (state) => {
    const tokens = state.tokens;
    const codeLines = linesInsideCode(tokens);
    const sourceLines = state.src.split("\n");
    const inserted = new Map<number, Token[]>();

    for (let line = 0; line < sourceLines.length; line++) {
      if (codeLines.has(line) || !isBlankSourceLine(sourceLines[line])) {
        continue;
      }
      const container = containerAt(tokens, line);
      const at = insertionIndex(tokens, line, container);
      const token = blankLineToken(state, line, container);
      const bucket = inserted.get(at);
      if (bucket) {
        bucket.push(token);
      } else {
        inserted.set(at, [token]);
      }
    }

    if (inserted.size === 0) {
      return;
    }
    state.tokens = tokensWithBlankLines(tokens, inserted);
  });
}

/** KaTeX HTML, or a red span with the source when the formula is rejected. */
function renderFormula(source: string, display: boolean): string {
  try {
    return katex.renderToString(source, {
      throwOnError: true,
      displayMode: display,
    });
  } catch {
    return `<span class="math-error">${escapeHtml(source)}</span>`;
  }
}

/** The list renderPreview created, where formula HTML waits out the sanitizer. */
function formulaSlots(env: Env | undefined): string[] | null {
  const slots = env?.mathSlots;
  if (!Array.isArray(slots)) {
    return null;
  }
  return slots as string[];
}

/** Store formula HTML and return the marker that survives sanitizing. */
function formulaMarker(env: Env | undefined, source: string, display: boolean): string {
  const slots = formulaSlots(env);
  const html = renderFormula(source, display);
  if (!slots) {
    return html;
  }
  const id = slots.length;
  slots.push(html);
  return `${slotOpen}${id}${slotClose}`;
}

/** Text of a block line, without the indent markdown-it already counted. */
function blockLine(state: StateBlock, line: number): string {
  const from = state.bMarks[line] + state.tShift[line];
  return state.src.slice(from, state.eMarks[line]);
}

/** A line that is only the display-math fence. */
function isDisplayFence(text: string): boolean {
  return text.trim() === "$$";
}

/**
One-line `$$...$$`. Null when the line is only `$$`, or the closer is missing.
The opener and the closer must not overlap, so `$$$` does not count.
*/
function sameLineFormula(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith("$$") || trimmed.length < 4 || !trimmed.endsWith("$$")) {
    return null;
  }
  return trimmed.slice(2, -2);
}

/**
Display math that starts a line.
A fence wins first, so a fenced `$$` stays code. A `$$` inside a list still matches.
*/
function mathBlock(state: StateBlock, startLine: number, endLine: number, silent: boolean): boolean {
  const opener = blockLine(state, startLine);
  const trimmed = opener.trim();
  if (!trimmed.startsWith("$$")) {
    return false;
  }

  let formula = "";
  let nextLine = startLine;
  if (isDisplayFence(trimmed)) {
    const lines: string[] = [];
    let closed = false;
    for (let line = startLine + 1; line < endLine; line++) {
      const text = blockLine(state, line);
      if (isDisplayFence(text)) {
        closed = true;
        nextLine = line + 1;
        break;
      }
      lines.push(text);
    }
    if (!closed) {
      return false;
    }
    formula = lines.join("\n");
  } else {
    const inner = sameLineFormula(opener);
    if (inner === null) {
      return false;
    }
    formula = inner;
    nextLine = startLine + 1;
  }

  if (silent) {
    return true;
  }

  const token = state.push("math_block", "div", 0);
  token.block = true;
  token.map = [startLine, nextLine];
  token.content = formula;
  token.markup = "$$";
  state.line = nextLine;
  return true;
}

function isInlineSpace(code: number): boolean {
  return code === 0x20 || code === 0x09;
}

/**
Closing `$` or `$$` on this same line.
A backslash hides the next character. Inline `$` cannot sit against a space.
`$$` inside an inline formula is not a single-dollar closer.
*/
function findMathCloser(src: string, from: number, max: number, display: boolean): number {
  let pos = from;
  while (pos < max) {
    const code = src.charCodeAt(pos);
    if (code === 0x0a) {
      return -1;
    }
    if (code === 0x5c) {
      pos += 2;
      continue;
    }
    if (code === 0x24) {
      const doubled = pos + 1 < max && src.charCodeAt(pos + 1) === 0x24;
      if (display) {
        if (doubled) {
          return pos;
        }
      } else if (doubled) {
        pos += 2;
        continue;
      } else if (!isInlineSpace(src.charCodeAt(pos - 1))) {
        return pos;
      }
    }
    pos += 1;
  }
  return -1;
}

/**
Inline `$...$`, or `$$...$$` in the middle of a line.
Runs after escape and backticks, so `\$` and inline code are already taken.
*/
function mathInline(state: StateInline, silent: boolean): boolean {
  const start = state.pos;
  const max = state.posMax;
  if (state.src.charCodeAt(start) !== 0x24) {
    return false;
  }

  const display = start + 1 < max && state.src.charCodeAt(start + 1) === 0x24;
  const marker = display ? 2 : 1;
  if (!display) {
    const next = state.src.charCodeAt(start + 1);
    if (!Number.isFinite(next) || isInlineSpace(next) || next === 0x0a) {
      return false;
    }
  }

  const close = findMathCloser(state.src, start + marker, max, display);
  if (close < 0) {
    return false;
  }

  if (!silent) {
    const token = state.push("math_inline", "span", 0);
    token.content = state.src.slice(start + marker, close);
    token.markup = display ? "$$" : "$";
  }
  state.pos = close + marker;
  return true;
}

/** Put each stored formula back into its marker. */
function fillFormulaSlots(html: string, slots: string[]): string {
  const pattern = new RegExp(`${slotOpen}(\\d+)${slotClose}`, "g");
  return html.replace(pattern, (_match, id: string) => {
    const slot = slots[Number(id)];
    if (slot === undefined) {
      return "";
    }
    return slot;
  });
}

/** The list renderPreview created, where chart HTML waits out the sanitizer. */
function chartSlots(env: Env | undefined): string[] | null {
  const slots = env?.chartSlots;
  if (!Array.isArray(slots)) {
    return null;
  }
  return slots as string[];
}

/** Store chart HTML and return the marker that survives sanitizing. */
function chartMarker(env: Env | undefined, html: string): string {
  const slots = chartSlots(env);
  if (!slots) {
    return html;
  }
  const id = slots.length;
  slots.push(html);
  return `${chartSlotOpen}${id}${chartSlotClose}`;
}

/** Put each stored chart back into its marker. */
function fillChartSlots(html: string, slots: string[]): string {
  const pattern = new RegExp(`${chartSlotOpen}(\\d+)${chartSlotClose}`, "g");
  return html.replace(pattern, (_match, id: string) => {
    const slot = slots[Number(id)];
    if (slot === undefined) {
      return "";
    }
    return slot;
  });
}

/** Language name of a fence, or empty when the fence has none. */
function fenceLanguage(info: string): string {
  const trimmed = info.trim();
  if (trimmed === "") {
    return "";
  }
  return trimmed.split(/\s+/)[0] ?? "";
}

/** data-line attributes already stored on the fence token. */
function lineAttrs(token: Token): string {
  const start = token.attrGet("data-line");
  const end = token.attrGet("data-line-end");
  if (start === null || end === null) {
    return "";
  }
  return ` data-line="${escapeHtml(String(start))}" data-line-end="${escapeHtml(String(end))}"`;
}

/**
A ```chart fence.
Valid JSON becomes a canvas slot. Broken JSON becomes an error slot, like a rejected formula.
*/
function renderChartFence(token: Token, env: Env | undefined): string {
  const source = token.content;
  const attrs = lineAttrs(token);
  if (!parseChart(source)) {
    return chartMarker(
      env,
      `<div class="chart-error"${attrs}>${escapeHtml(source)}</div>\n`,
    );
  }
  return chartMarker(
    env,
    `<div class="chart-block"${attrs}><canvas></canvas><pre class="chart-source">${escapeHtml(source)}</pre></div>\n`,
  );
}

/** Closing `==` on this same line. A backslash hides the next character. */
function findMarkCloser(src: string, from: number, max: number): number {
  let pos = from;
  while (pos < max) {
    const code = src.charCodeAt(pos);
    if (code === 0x0a) {
      return -1;
    }
    if (code === 0x5c) {
      pos += 2;
      continue;
    }
    if (code === 0x3d && pos + 1 < max && src.charCodeAt(pos + 1) === 0x3d) {
      return pos;
    }
    pos += 1;
  }
  return -1;
}

/**
Inline `==text==`.
Runs after backticks and math, so code and formulas keep their own markers.
Inner Markdown is parsed again, so `==**negrita**==` still bolds.
*/
function markInline(state: StateInline, silent: boolean): boolean {
  const start = state.pos;
  const max = state.posMax;
  if (state.src.charCodeAt(start) !== 0x3d || start + 1 >= max || state.src.charCodeAt(start + 1) !== 0x3d) {
    return false;
  }
  if (start + 2 < max && state.src.charCodeAt(start + 2) === 0x3d) {
    return false;
  }

  const close = findMarkCloser(state.src, start + 2, max);
  if (close < 0 || close === start + 2) {
    return false;
  }
  if (close + 2 < max && state.src.charCodeAt(close + 2) === 0x3d) {
    return false;
  }

  if (!silent) {
    const open = state.push("mark_open", "mark", 1);
    open.markup = "==";
    const oldMax = state.posMax;
    state.pos = start + 2;
    state.posMax = close;
    state.md.inline.tokenize(state);
    state.posMax = oldMax;
    const closeToken = state.push("mark_close", "mark", -1);
    closeToken.markup = "==";
  }
  state.pos = close + 2;
  return true;
}

const markdown = new MarkdownIt({
  html: false,
  // A single Enter is a line break. Blank lines are kept by preserveBlankLines.
  breaks: true,
  highlight: highlightCode,
});

markdown.use(taskLists, { enabled: true });
markdown.block.ruler.after("fence", "math_block", mathBlock);
markdown.inline.ruler.after("backticks", "math_inline", mathInline);
markdown.inline.ruler.after("math_inline", "mark_inline", markInline);
preserveBlankLines(markdown);
rememberSourceLines(markdown);

const defaultFence = markdown.renderer.rules.fence;
markdown.renderer.rules.fence = (tokens, index, options, env, self) => {
  const token = tokens[index];
  if (fenceLanguage(token.info) === "chart") {
    return renderChartFence(token, env);
  }
  if (defaultFence) {
    return defaultFence(tokens, index, options, env, self);
  }
  return self.renderToken(tokens, index, options);
};

markdown.renderer.rules.math_block = (tokens, index, _options, env, self) => {
  const token = tokens[index];
  const marker = formulaMarker(env, token.content, true);
  return `<div class="math-block"${self.renderAttrs(token)}>${marker}</div>\n`;
};

markdown.renderer.rules.math_inline = (tokens, index, _options, env) => {
  const token = tokens[index];
  const marker = formulaMarker(env, token.content, token.markup === "$$");
  return `<span class="math-inline">${marker}</span>`;
};

markdown.renderer.rules.blank_line = (tokens, index, _options, _env, self) => {
  const token = tokens[index];
  return `<${token.tag}${self.renderAttrs(token)}></${token.tag}>\n`;
};

markdown.renderer.rules.html_inline = (tokens, index) => {
  const content = tokens[index].content;
  if (content === taskCheckbox || content === taskCheckedCheckbox) {
    return content;
  }
  return escapeHtml(content);
};

/** Raster types the preview will load from disk. SVG stays out. */
const rasterExtensions = new Set(["png", "jpg", "jpeg", "gif", "webp", "bmp", "ico"]);

let sanitizeHooksReady = false;

/** True when the src is a remote https image. */
function isHttpsSrc(src: string): boolean {
  return src.trim().toLowerCase().startsWith("https://");
}

/** Decode `%20` and `%5C`. A broken escape stays as written. */
function decodeImageSrc(src: string): string {
  try {
    return decodeURIComponent(src);
  } catch {
    return src;
  }
}

/** Path without `?query` or `#hash`. */
function imagePathOnly(src: string): string {
  const noHash = src.split("#")[0] ?? src;
  return noHash.split("?")[0] ?? noHash;
}

/** File name of an image src, decoded, without folders. */
function imageFileName(src: string): string {
  const path = imagePathOnly(decodeImageSrc(src.trim())).replaceAll("\\", "/");
  const slash = path.lastIndexOf("/");
  if (slash >= 0) {
    return path.slice(slash + 1);
  }
  return path;
}

/** Lowercase extension of a file path, or empty. */
function imageExtension(src: string): string {
  const name = imageFileName(src);
  const dot = name.lastIndexOf(".");
  if (dot < 0 || dot === name.length - 1) {
    return "";
  }
  return name.slice(dot + 1).toLowerCase();
}

/** If a local image has no alt, use the file name so a missing file can show the broken icon. */
function fillEmptyLocalAlt(node: Element, src: string): void {
  const alt = (node.getAttribute("alt") ?? "").trim();
  if (alt !== "") {
    return;
  }
  const name = imageFileName(src);
  if (name !== "") {
    node.setAttribute("alt", name);
  }
}

/** `C:/...` or `C:\...`. A Windows drive is not a URL scheme. */
function isWindowsAbsolute(path: string): boolean {
  return /^[a-zA-Z]:[\\/]/.test(path);
}

/** True for a disk path whose extension is a raster image. */
function isLocalRasterSrc(src: string): boolean {
  const trimmed = src.trim();
  if (trimmed === "" || isHttpsSrc(trimmed)) {
    return false;
  }
  const decoded = decodeImageSrc(trimmed);
  if (!isWindowsAbsolute(decoded) && /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(decoded)) {
    return false;
  }
  if (decoded.startsWith("//")) {
    return false;
  }
  return rasterExtensions.has(imageExtension(trimmed));
}

/**
Walk `.` and `..` in a slash-separated path.
`root` is `/` on Unix, `C:` on Windows, or empty for a relative result.
*/
function collapsePath(root: string, parts: string[]): string {
  const stack: string[] = [];
  for (const part of parts) {
    if (part === "" || part === ".") {
      continue;
    }
    if (part === "..") {
      if (stack.length > 0) {
        stack.pop();
      }
      continue;
    }
    stack.push(part);
  }
  if (root === "/") {
    return `/${stack.join("/")}`;
  }
  if (root !== "") {
    if (stack.length === 0) {
      return `${root}/`;
    }
    return `${root}/${stack.join("/")}`;
  }
  return stack.join("/");
}

/** Split a path into a root and its parts, using `/`. */
function splitDiskPath(path: string): { root: string; parts: string[] } {
  const unix = path.replaceAll("\\", "/");
  if (/^[a-zA-Z]:\//.test(unix) || /^[a-zA-Z]:$/.test(unix)) {
    return { root: unix.slice(0, 2), parts: unix.slice(2).split("/") };
  }
  if (unix.startsWith("/")) {
    return { root: "/", parts: unix.slice(1).split("/") };
  }
  return { root: "", parts: unix.split("/") };
}

/** Put backslashes back when the note path uses them. */
function nativeDiskPath(path: string, notePath: string): string {
  if (notePath.includes("\\")) {
    return path.replaceAll("/", "\\");
  }
  return path;
}

/**
Absolute disk path of a local image, from the note folder.
Null when the src is not a local raster, or the note has no path.
ponytail: joins and collapses `.` / `..` here. A Node `path` helper or a Rust command would replace this if the cases grow.
*/
function resolveLocalImagePath(src: string, notePath: string | null): string | null {
  if (!notePath || !isLocalRasterSrc(src)) {
    return null;
  }
  const decoded = imagePathOnly(decodeImageSrc(src.trim())).replaceAll("\\", "/");
  if (decoded.startsWith("/") || isWindowsAbsolute(decoded)) {
    const split = splitDiskPath(decoded);
    return nativeDiskPath(collapsePath(split.root, split.parts), notePath);
  }
  const folder = folderOf(notePath);
  if (folder === "") {
    return null;
  }
  const joined = `${folder.replaceAll("\\", "/")}/${decoded}`;
  const split = splitDiskPath(joined);
  return nativeDiskPath(collapsePath(split.root, split.parts), notePath);
}

/** Point each local raster `src` at the asset protocol. https stays as written. */
function rewriteLocalImages(html: string, notePath: string | null): string {
  if (!notePath || typeof document === "undefined" || !isTauri()) {
    return html;
  }
  const box = document.createElement("div");
  box.innerHTML = html;
  const images = box.querySelectorAll("img");
  for (const img of images) {
    const src = img.getAttribute("src") ?? "";
    if (isHttpsSrc(src)) {
      continue;
    }
    const absolute = resolveLocalImagePath(src, notePath);
    if (!absolute) {
      continue;
    }
    img.setAttribute("src", convertFileSrc(absolute));
  }
  return box.innerHTML;
}

/** Keep https images and local raster paths. Drop other inputs that are not a task checkbox. */
function installSanitizeHooks(): void {
  if (sanitizeHooksReady) {
    return;
  }
  sanitizeHooksReady = true;

  DOMPurify.addHook("uponSanitizeElement", (node) => {
    if (!(node instanceof Element)) {
      return;
    }

    const tag = node.tagName.toLowerCase();
    if (tag === "img") {
      const src = node.getAttribute("src") ?? "";
      if (!isHttpsSrc(src) && !isLocalRasterSrc(src)) {
        node.remove();
      } else if (isLocalRasterSrc(src)) {
        fillEmptyLocalAlt(node, src);
      }
    }

    if (tag === "input") {
      const type = (node.getAttribute("type") ?? "").toLowerCase();
      const taskBox = node.classList.contains("task-list-item-checkbox");
      if (type !== "checkbox" || !taskBox) {
        node.remove();
      }
    }
  });

  DOMPurify.addHook("uponSanitizeAttribute", (node, data) => {
    if (!(node instanceof Element)) {
      return;
    }
    if (node.tagName.toLowerCase() !== "img" || data.attrName !== "src") {
      return;
    }
    if (isLocalRasterSrc(data.attrValue)) {
      data.forceKeepAttr = true;
    }
  });
}

/**
Flip `[ ]` and `[x]` or `[X]` on a 1-based source line.
Null when that line is not a task item.
*/
export function toggleTaskLine(source: string, line: number): string | null {
  const lines = source.split("\n");
  const index = line - 1;
  if (index < 0 || index >= lines.length) {
    return null;
  }

  const current = lines[index];
  const match = /^(\s*(?:[-+*]|\d+[.)])\s+)\[([ xX])\](.*)$/.exec(current);
  if (!match) {
    return null;
  }

  let nextMark = "x";
  if (match[2] !== " ") {
    nextMark = " ";
  }
  lines[index] = `${match[1]}[${nextMark}]${match[3]}`;
  return lines.join("\n");
}

/** Turn Markdown into sanitized HTML for the preview pane. */
export function renderPreview(source: string, notePath: string | null = null): string {
  installSanitizeHooks();
  const env: Env = { mathSlots: [], chartSlots: [] };
  const html = markdown.render(source, env);
  const clean = DOMPurify.sanitize(html, {
    ADD_TAGS: ["input"],
    ADD_ATTR: ["checked", "type", "class"],
  });
  const rewritten = rewriteLocalImages(clean, notePath);
  const formulas = formulaSlots(env);
  const charts = chartSlots(env);
  let filled = rewritten;
  if (formulas) {
    filled = fillFormulaSlots(filled, formulas);
  }
  if (charts) {
    filled = fillChartSlots(filled, charts);
  }
  return filled;
}

/** Fail at startup in dev if blank lines collapse again. */
function checkBlankLines(): void {
  assertBlankCount("a\nb", 0, "a single Enter is a break");
  assertBlankCount("a\n\n\n\n\n\nb", 5, "five blank lines");
  assertBlankCount("```\n\n\n```", 0, "blank lines inside a fence");
  assertBlankCount("- uno\n\n\n- dos", 2, "blank lines between list items");
  assertBlankCount("> a\n>\n> b", 1, "an empty quote line");

  const broken = renderPreview("sadsa\nsada");
  if (!broken.includes("<br>")) {
    throw new Error("blank lines failed: a single Enter should be a <br>");
  }
}

/** Fail at startup in dev if formulas slip into code or skip KaTeX. */
function checkMath(): void {
  assertMath("$\\frac{a}{b}$", ["katex"], [], "an inline fraction");

  const aligned = ["$$", "\\begin{aligned}", "x + y &= 10 \\\\", "2x - y &= 5", "\\end{aligned}", "$$"].join(
    "\n",
  );
  assertMath(aligned, ["katex-display", "data-line"], [], "an aligned block");

  assertMath("$ x$", [], ["katex"], "a spaced dollar is text");

  const fenced = [
    "```latex",
    "$$\\begin{aligned} x + y &= 10 \\\\ 2x - y &= 5 \\end{aligned}$$",
    "```",
  ].join("\n");
  assertMath(fenced, [], ["katex"], "a fenced formula stays code");

  assertMath("$\\frac{a$\n\nsigue", ["math-error", "sigue"], [], "a broken formula keeps the next paragraph");
}

function assertMath(source: string, includes: string[], excludes: string[], label: string): void {
  const html = renderPreview(source);
  for (const piece of includes) {
    if (!html.includes(piece)) {
      throw new Error(`math failed: ${label} (missing ${piece})`);
    }
  }
  for (const piece of excludes) {
    if (html.includes(piece)) {
      throw new Error(`math failed: ${label} (unexpected ${piece})`);
    }
  }
}

function assertBlankCount(source: string, expected: number, label: string): void {
  const html = renderPreview(source);
  const found = html.split("blank-line").length - 1;
  if (found !== expected) {
    throw new Error(`blank lines failed: ${label} (got ${found}, want ${expected})`);
  }
}

/** Fail at startup in dev if a preview click would toggle the wrong task line. */
function checkTaskToggle(): void {
  assertToggle("- [ ] open", 1, "- [x] open", "an open task closes");
  assertToggle("- [x] done", 1, "- [ ] done", "a closed task opens");
  assertToggle("- [X] done", 1, "- [ ] done", "an uppercase mark opens");
  assertToggle("- [ ] parent\n  - [ ] child", 2, "- [ ] parent\n  - [x] child", "a nested task");
  assertToggle("- plain item", 1, null, "a line that is not a task");

  const html = renderPreview("- [ ] open\n- [x] done");
  if (!html.includes("task-list-item-checkbox") || html.includes("disabled")) {
    throw new Error("task toggle failed: preview checkboxes should be clickable");
  }
}

function assertToggle(source: string, line: number, expected: string | null, label: string): void {
  const next = toggleTaskLine(source, line);
  if (next !== expected) {
    throw new Error(`task toggle failed: ${label}`);
  }
}

/** Fail at startup in dev if chart fences or == marks skip the preview. */
function checkChartsAndMarks(): void {
  const chart = [
    "```chart",
    '{ "type": "bar", "data": { "labels": ["A"], "datasets": [{ "data": [1] }] } }',
    "```",
  ].join("\n");
  assertPreview(chart, ["chart-block", "canvas", "data-line"], ["chart-error"], "a valid chart fence");

  const broken = ["```chart", "{ nope", "```"].join("\n");
  assertPreview(broken, ["chart-error"], ["chart-block"], "broken chart JSON");

  const otherFence = [
    "```json",
    '{ "type": "bar", "data": { "labels": ["A"], "datasets": [{ "data": [1] }] } }',
    "```",
  ].join("\n");
  assertPreview(otherFence, [], ["chart-block"], "a json fence stays code");

  assertPreview("==hola==", ["<mark>", "hola"], [], "a marked word");
  assertPreview("`==hola==`", [], ["<mark>"], "a mark inside inline code");
  assertPreview("==**hola**==", ["<mark>", "<strong>"], [], "bold inside a mark");
}

function assertPreview(source: string, includes: string[], excludes: string[], label: string): void {
  const html = renderPreview(source);
  for (const piece of includes) {
    if (!html.includes(piece)) {
      throw new Error(`preview failed: ${label} (missing ${piece})`);
    }
  }
  for (const piece of excludes) {
    if (html.includes(piece)) {
      throw new Error(`preview failed: ${label} (unexpected ${piece})`);
    }
  }
}

/** Fail at startup in dev if a local image path resolves to the wrong file. */
function checkLocalImages(): void {
  assertResolved("foto.png", "C:\\Notes\\a.md", "C:\\Notes\\foto.png", "a file beside the note");
  assertResolved("../img/a.png", "C:\\Notes\\sub\\a.md", "C:\\Notes\\img\\a.png", "a parent folder");
  assertResolved("mi%20foto.png", "C:\\Notes\\a.md", "C:\\Notes\\mi foto.png", "an encoded space");
  assertResolved("C:/Pics/a.PNG", "C:\\Notes\\a.md", "C:\\Pics\\a.PNG", "an absolute Windows path");
  assertResolved("/home/u/foto.png", "/home/u/notes/a.md", "/home/u/foto.png", "an absolute Unix path");
  assertResolved("../img/a.png", "/home/u/notes/a.md", "/home/u/img/a.png", "a Unix parent folder");

  if (resolveLocalImagePath("foto.png", null) !== null) {
    throw new Error("images failed: a note without a path should not resolve");
  }
  if (isLocalRasterSrc("dibujo.svg") || isLocalRasterSrc("http://ex.com/a.png")) {
    throw new Error("images failed: svg and http should stay out");
  }
  if (!isLocalRasterSrc("foto.PNG") || !isHttpsSrc("https://ex.com/a.png")) {
    throw new Error("images failed: raster and https should stay in");
  }

  const remote = renderPreview("![](https://ex.com/a.png)");
  if (!remote.includes("https://ex.com/a.png")) {
    throw new Error("images failed: https should stay in the preview");
  }
  const svg = renderPreview("![](dibujo.svg)");
  if (svg.includes("<img")) {
    throw new Error("images failed: svg should leave the preview");
  }
  const http = renderPreview("![](http://ex.com/a.png)");
  if (http.includes("<img")) {
    throw new Error("images failed: http should leave the preview");
  }
  const local = renderPreview("![](foto.png)");
  if (!local.includes("foto.png")) {
    throw new Error("images failed: a local raster should survive sanitize");
  }
  const windows = renderPreview("![](C:/Users/a/foto.png)");
  if (!windows.includes("<img") || !windows.toLowerCase().includes("foto.png")) {
    throw new Error("images failed: a Windows absolute path should survive sanitize");
  }
  const emptyAlt = renderPreview("![](no-such.png)");
  if (!emptyAlt.includes('alt="no-such.png"')) {
    throw new Error("images failed: an empty alt should become the file name");
  }
  const writtenAlt = renderPreview("![foto](foto.png)");
  if (!writtenAlt.includes('alt="foto"')) {
    throw new Error("images failed: a written alt should stay");
  }
  const spaced = renderPreview("![](mi%20foto.png)");
  if (!spaced.includes('alt="mi foto.png"')) {
    throw new Error("images failed: an encoded space should decode in the alt");
  }
}

function assertResolved(src: string, notePath: string, expected: string, label: string): void {
  const got = resolveLocalImagePath(src, notePath);
  if (got !== expected) {
    throw new Error(`images failed: ${label} (got ${got}, want ${expected})`);
  }
}

/** Fail at startup in dev if a sample note or a KaTeX guide leaves a rejected formula. */
function checkNotes(): void {
  const langs = ["en", "es", "fr"] as const;
  for (const lang of langs) {
    const sample = renderPreview(sampleNote(lang));
    if (!sample.includes("katex") || sample.includes("math-error")) {
      throw new Error(`notes failed: sample ${lang} formula`);
    }
    const guide = renderPreview(katexGuide(lang));
    if (!guide.includes("katex") || guide.includes("math-error")) {
      throw new Error(`notes failed: KaTeX guide ${lang}`);
    }
  }
}

if (import.meta.env.DEV && typeof window !== "undefined") {
  checkBlankLines();
  checkMath();
  checkNotes();
  checkTaskToggle();
  checkChartsAndMarks();
  checkLocalImages();
}
