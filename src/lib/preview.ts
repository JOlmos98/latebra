import DOMPurify from "dompurify";
import hljs from "highlight.js/lib/common";
import MarkdownIt, { type StateCore, type Token } from "markdown-it";
import taskLists from "markdown-it-task-lists";

/** The only raw HTML the task-list plugin is allowed to emit. */
const disabledCheckbox =
  '<input class="task-list-item-checkbox" disabled="" type="checkbox">';
const disabledCheckedCheckbox =
  '<input class="task-list-item-checkbox" checked="" disabled="" type="checkbox">';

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

const markdown = new MarkdownIt({
  html: false,
  // A single Enter is a line break. Blank lines are kept by preserveBlankLines.
  breaks: true,
  highlight: highlightCode,
});

markdown.use(taskLists, { enabled: false });
preserveBlankLines(markdown);
rememberSourceLines(markdown);

markdown.renderer.rules.blank_line = (tokens, index, _options, _env, self) => {
  const token = tokens[index];
  return `<${token.tag}${self.renderAttrs(token)}></${token.tag}>\n`;
};

markdown.renderer.rules.html_inline = (tokens, index) => {
  const content = tokens[index].content;
  if (content === disabledCheckbox || content === disabledCheckedCheckbox) {
    return content;
  }
  return escapeHtml(content);
};

let sanitizeHooksReady = false;

/** Drop images that are not https, and inputs that are not a disabled checkbox. */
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
      if (!src.toLowerCase().startsWith("https://")) {
        node.remove();
      }
    }

    if (tag === "input") {
      const type = (node.getAttribute("type") ?? "").toLowerCase();
      const disabled = node.hasAttribute("disabled");
      if (type !== "checkbox" || !disabled) {
        node.remove();
      }
    }
  });
}

/** Turn Markdown into sanitized HTML for the preview pane. */
export function renderPreview(source: string): string {
  installSanitizeHooks();
  const html = markdown.render(source);
  return DOMPurify.sanitize(html, {
    ADD_TAGS: ["input"],
    ADD_ATTR: ["disabled", "checked", "type"],
  });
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

function assertBlankCount(source: string, expected: number, label: string): void {
  const html = renderPreview(source);
  const found = html.split("blank-line").length - 1;
  if (found !== expected) {
    throw new Error(`blank lines failed: ${label} (got ${found}, want ${expected})`);
  }
}

if (import.meta.env.DEV && typeof window !== "undefined") {
  checkBlankLines();
}
