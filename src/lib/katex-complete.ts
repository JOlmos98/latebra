import {
  autocompletion,
  insertCompletionText,
  pickedCompletion,
  snippet,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from "@codemirror/autocomplete";
import type { Extension } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { LatexSuggest } from "./settings";

/** A closed formula's content. The cursor may sit on either edge of this range. */
type MathRange = {
  from: number;
  to: number;
};

type SourceLine = {
  start: number;
  text: string;
};

/** One KaTeX command. A template uses ${} for the first snippet field. */
type KatexCommand = {
  name: string;
  template?: string;
};

/** Bare `\` shows these when Settings asks for the common commands. */
export const commonKatexCommands = [
  "\\frac",
  "\\sqrt",
  "\\sum",
  "\\int",
  "\\alpha",
  "\\infty",
  "\\text",
  "\\begin",
  "\\vec",
  "\\mathbb",
] as const;

/** Environments named in the KaTeX guide. */
export const katexEnvironments = [
  "aligned",
  "pmatrix",
  "bmatrix",
  "Bmatrix",
  "vmatrix",
  "Vmatrix",
  "smallmatrix",
  "array",
] as const;

/**
Curated KaTeX commands. The guide is the core; the rest are common extras
so the filtered list is wider than the cheat sheet.
*/
const katexCommands: KatexCommand[] = [
  { name: "\\frac", template: "\\frac{${}}{${}}" },
  { name: "\\sqrt", template: "\\sqrt{${}}" },
  { name: "\\sum" },
  { name: "\\int" },
  { name: "\\prod" },
  { name: "\\lim" },
  { name: "\\infty" },
  { name: "\\partial" },
  { name: "\\nabla" },
  { name: "\\cdot" },
  { name: "\\times" },
  { name: "\\div" },
  { name: "\\pm" },
  { name: "\\mp" },
  { name: "\\to" },
  { name: "\\mapsto" },
  { name: "\\vec", template: "\\vec{${}}" },
  { name: "\\hat", template: "\\hat{${}}" },
  { name: "\\bar", template: "\\bar{${}}" },
  { name: "\\tilde", template: "\\tilde{${}}" },
  { name: "\\dot", template: "\\dot{${}}" },
  { name: "\\ddot", template: "\\ddot{${}}" },
  { name: "\\overline", template: "\\overline{${}}" },
  { name: "\\underline", template: "\\underline{${}}" },
  { name: "\\text", template: "\\text{${}}" },
  { name: "\\mathrm", template: "\\mathrm{${}}" },
  { name: "\\mathbf", template: "\\mathbf{${}}" },
  { name: "\\mathit", template: "\\mathit{${}}" },
  { name: "\\mathcal", template: "\\mathcal{${}}" },
  { name: "\\mathbb", template: "\\mathbb{${}}" },
  { name: "\\mathsf", template: "\\mathsf{${}}" },
  { name: "\\mathtt", template: "\\mathtt{${}}" },
  { name: "\\operatorname", template: "\\operatorname{${}}" },
  { name: "\\begin", template: "\\begin{${}}" },
  { name: "\\end", template: "\\end{${}}" },
  { name: "\\left" },
  { name: "\\right" },
  { name: "\\bigl" },
  { name: "\\bigr" },
  { name: "\\langle" },
  { name: "\\rangle" },
  { name: "\\lvert" },
  { name: "\\rvert" },
  { name: "\\lVert" },
  { name: "\\rVert" },
  { name: "\\lfloor" },
  { name: "\\rfloor" },
  { name: "\\lceil" },
  { name: "\\rceil" },
  { name: "\\{" },
  { name: "\\}" },
  { name: "\\neq" },
  { name: "\\approx" },
  { name: "\\equiv" },
  { name: "\\propto" },
  { name: "\\leq" },
  { name: "\\geq" },
  { name: "\\lt" },
  { name: "\\gt" },
  { name: "\\ll" },
  { name: "\\gg" },
  { name: "\\Rightarrow" },
  { name: "\\Leftrightarrow" },
  { name: "\\rightarrow" },
  { name: "\\leftarrow" },
  { name: "\\leftrightarrow" },
  { name: "\\in" },
  { name: "\\notin" },
  { name: "\\subset" },
  { name: "\\subseteq" },
  { name: "\\supset" },
  { name: "\\supseteq" },
  { name: "\\cup" },
  { name: "\\cap" },
  { name: "\\emptyset" },
  { name: "\\varnothing" },
  { name: "\\forall" },
  { name: "\\exists" },
  { name: "\\land" },
  { name: "\\lor" },
  { name: "\\neg" },
  { name: "\\therefore" },
  { name: "\\because" },
  { name: "\\ldots" },
  { name: "\\cdots" },
  { name: "\\vdots" },
  { name: "\\ddots" },
  { name: "\\quad" },
  { name: "\\qquad" },
  { name: "\\sin" },
  { name: "\\cos" },
  { name: "\\tan" },
  { name: "\\log" },
  { name: "\\ln" },
  { name: "\\exp" },
  { name: "\\max" },
  { name: "\\min" },
  { name: "\\det" },
  { name: "\\alpha" },
  { name: "\\beta" },
  { name: "\\gamma" },
  { name: "\\delta" },
  { name: "\\epsilon" },
  { name: "\\varepsilon" },
  { name: "\\zeta" },
  { name: "\\eta" },
  { name: "\\theta" },
  { name: "\\vartheta" },
  { name: "\\iota" },
  { name: "\\kappa" },
  { name: "\\lambda" },
  { name: "\\mu" },
  { name: "\\nu" },
  { name: "\\xi" },
  { name: "\\pi" },
  { name: "\\rho" },
  { name: "\\sigma" },
  { name: "\\tau" },
  { name: "\\upsilon" },
  { name: "\\phi" },
  { name: "\\varphi" },
  { name: "\\chi" },
  { name: "\\psi" },
  { name: "\\omega" },
  { name: "\\Gamma" },
  { name: "\\Delta" },
  { name: "\\Theta" },
  { name: "\\Lambda" },
  { name: "\\Xi" },
  { name: "\\Pi" },
  { name: "\\Sigma" },
  { name: "\\Upsilon" },
  { name: "\\Phi" },
  { name: "\\Psi" },
  { name: "\\Omega" },
];

const commandByName = new Map(katexCommands.map((command) => [command.name, command]));

/** Settings start on the ten common commands. */
let suggestMode: LatexSuggest = "common";

/** Commands accepted from the menu, newest first. */
let recentCommands: string[] = [];

/** Page callback so a picked command can be stored in settings. */
let onPickCommand: ((command: string) => void) | null = null;

/** Remember the menu mode and the recent list for the next completion. */
export function setKatexSuggest(mode: LatexSuggest, recents: string[]): void {
  suggestMode = mode;
  recentCommands = recents;
}

/** Called when the user accepts a command from the menu. */
export function setKatexPickHandler(handler: ((command: string) => void) | null): void {
  onPickCommand = handler;
}

/** CodeMirror extension that completes KaTeX inside a closed formula. */
export function katexCompletionExtension(): Extension {
  return autocompletion({
    override: [katexCompletionSource],
    icons: false,
    activateOnTyping: true,
    filterStrict: true,
  });
}

/** Offer commands only when the cursor is inside a closed `$...$` or `$$...$$`. */
function katexCompletionSource(context: CompletionContext): CompletionResult | null {
  const text = context.state.doc.toString();
  if (!cursorInClosedMath(text, context.pos)) {
    return null;
  }

  const environment = context.matchBefore(/\\begin\{[A-Za-z*]*$/);
  if (environment) {
    return {
      from: environment.from + "\\begin{".length,
      options: katexEnvironments.map((name) => ({ label: name, type: "keyword" })),
      validFor: /^[A-Za-z*]*$/,
    };
  }

  const command = context.matchBefore(/\\[A-Za-z]*$/);
  if (!command) {
    return null;
  }

  const names = command.text === "\\" ? openingCommandNames() : katexCommands.map((item) => item.name);
  return {
    from: command.from,
    options: names.map((name) => commandCompletion(name)),
    validFor: command.text === "\\" ? /^\\$/ : /^\\[A-Za-z]*$/,
  };
}

/** Ten commands for a bare backslash. Recents fall back to the common list. */
function openingCommandNames(): string[] {
  if (suggestMode === "recent" && recentCommands.length > 0) {
    return recentCommands.slice(0, 10);
  }
  return [...commonKatexCommands];
}

/** One menu row. Commands with braces insert a snippet and place the cursor. */
function commandCompletion(name: string): Completion {
  const command = commandByName.get(name);
  const template = command?.template;
  return {
    label: name,
    type: "keyword",
    apply: (view, completion, from, to) => {
      applyCommand(view, completion, from, to, name, template);
    },
  };
}

/** Insert the command or its snippet, then remember it as recent. */
function applyCommand(
  view: EditorView,
  completion: Completion,
  from: number,
  to: number,
  name: string,
  template: string | undefined,
): void {
  if (template) {
    snippet(template)(view, completion, from, to);
  } else {
    view.dispatch({
      ...insertCompletionText(view.state, name, from, to),
      annotations: pickedCompletion.of(completion),
    });
  }
  if (onPickCommand) {
    onPickCommand(name);
  }
}

/**
True when `pos` sits in the content of a closed formula the preview would render.
The dollars themselves are outside. An unclosed opener does not count.
*/
export function cursorInClosedMath(text: string, pos: number): boolean {
  const range = closedMathAt(text, pos);
  if (!range) {
    return false;
  }
  return pos >= range.from && pos <= range.to;
}

/** Content range of the closed formula that holds `pos`, if there is one. */
function closedMathAt(text: string, pos: number): MathRange | null {
  const lines = splitLines(text);
  const fences = fenceLines(lines);
  let lineIndex = 0;

  while (lineIndex < lines.length) {
    if (fences[lineIndex]) {
      lineIndex += 1;
      continue;
    }

    const block = readBlockMath(lines, fences, lineIndex);
    if (block) {
      if (pos >= block.from && pos <= block.to) {
        return { from: block.from, to: block.to };
      }
      lineIndex = block.nextLine;
      continue;
    }

    const line = lines[lineIndex];
    const lineEnd = line.start + line.text.length;
    if (pos >= line.start && pos <= lineEnd) {
      const inline = inlineMathAt(line, pos);
      if (inline) {
        return inline;
      }
    }
    lineIndex += 1;
  }

  return null;
}

/** Split on `\n`. Each line keeps its start offset in the document. */
function splitLines(text: string): SourceLine[] {
  const lines: SourceLine[] = [];
  let start = 0;
  for (let index = 0; index <= text.length; index++) {
    if (index === text.length || text.charCodeAt(index) === 0x0a) {
      lines.push({ start, text: text.slice(start, index) });
      start = index + 1;
    }
  }
  return lines;
}

/**
Fence lines and the code between them. A `$$` there stays code.
ponytail: indented code blocks are not skipped; a formula there can still open the menu. Upgrade by tracking markdown-it's code_block lines.
*/
function fenceLines(lines: SourceLine[]): boolean[] {
  const inside = lines.map(() => false);
  let open: string | null = null;

  for (let index = 0; index < lines.length; index++) {
    const mark = fenceMark(lines[index].text);
    if (open === null) {
      if (mark) {
        open = mark;
        inside[index] = true;
      }
      continue;
    }
    inside[index] = true;
    if (mark && mark[0] === open[0] && mark.length >= open.length) {
      open = null;
    }
  }

  return inside;
}

/** Opening or closing fence marker, or null. Up to three leading spaces. */
function fenceMark(text: string): string | null {
  const match = /^ {0,3}(`{3,}|~{3,})/.exec(text);
  if (!match) {
    return null;
  }
  return match[1];
}

/**
Display math that starts a line, after a quote or list marker.
Returns the content range and the line after the closer.
*/
function readBlockMath(
  lines: SourceLine[],
  fences: boolean[],
  startLine: number,
): { from: number; to: number; nextLine: number } | null {
  const opener = mathLead(lines[startLine].text);
  if (!opener.startsWith("$$")) {
    return null;
  }

  if (opener.trim() === "$$") {
    for (let line = startLine + 1; line < lines.length; line++) {
      if (fences[line]) {
        return null;
      }
      if (mathLead(lines[line].text).trim() === "$$") {
        if (line === startLine + 1) {
          return { from: 0, to: -1, nextLine: line + 1 };
        }
        const from = lines[startLine + 1].start;
        const to = lines[line].start - 1;
        return { from, to, nextLine: line + 1 };
      }
    }
    return null;
  }

  const same = sameLineDisplay(lines[startLine]);
  if (!same) {
    return null;
  }
  return { from: same.from, to: same.to, nextLine: startLine + 1 };
}

/** One-line `$$...$$`. The opener and closer must not overlap. */
function sameLineDisplay(line: SourceLine): MathRange | null {
  const trimmed = mathLead(line.text).trim();
  if (!trimmed.startsWith("$$") || trimmed.length < 4 || !trimmed.endsWith("$$")) {
    return null;
  }
  const open = line.text.indexOf("$$");
  const close = line.text.lastIndexOf("$$");
  if (open < 0 || close < open + 2) {
    return null;
  }
  return {
    from: line.start + open + 2,
    to: line.start + close,
  };
}

/** Drop quote marks and a list marker so `$$` in those blocks still counts. */
function mathLead(text: string): string {
  let rest = text.trimStart();
  while (rest.startsWith(">")) {
    rest = rest.slice(1).trimStart();
  }
  const list = /^(?:[-+*]|\d+[.)])\s+/.exec(rest);
  if (list) {
    rest = rest.slice(list[0].length);
  }
  return rest;
}

/** Inline `$...$` or `$$...$$` on this line, if `pos` is in the content. */
function inlineMathAt(line: SourceLine, pos: number): MathRange | null {
  const text = line.text;
  const code = inlineCodeMask(text);
  let index = 0;

  while (index < text.length) {
    if (code[index] || isEscaped(text, index) || text.charCodeAt(index) !== 0x24) {
      index += 1;
      continue;
    }

    const display = index + 1 < text.length && text.charCodeAt(index + 1) === 0x24;
    const marker = display ? 2 : 1;
    if (!display) {
      const next = text.charCodeAt(index + 1);
      if (!Number.isFinite(next) || isInlineSpace(next)) {
        index += 1;
        continue;
      }
    }

    const close = findMathCloser(text, index + marker, text.length, display);
    if (close < 0) {
      index += marker;
      continue;
    }

    const from = line.start + index + marker;
    const to = line.start + close;
    if (pos >= from && pos <= to) {
      return { from, to };
    }
    index = close + marker;
  }

  return null;
}

/** True for characters that sit inside inline `code`. */
function inlineCodeMask(text: string): boolean[] {
  const mask = text.split("").map(() => false);
  let index = 0;
  while (index < text.length) {
    if (text[index] !== "`" || isEscaped(text, index)) {
      index += 1;
      continue;
    }
    let ticks = 1;
    while (index + ticks < text.length && text[index + ticks] === "`") {
      ticks += 1;
    }
    const close = text.indexOf("`".repeat(ticks), index + ticks);
    if (close < 0) {
      break;
    }
    for (let mark = index; mark < close + ticks; mark++) {
      mask[mark] = true;
    }
    index = close + ticks;
  }
  return mask;
}

/**
Closing `$` or `$$` on this same line.
A backslash hides the next character. Inline `$` cannot sit against a space.
*/
function findMathCloser(text: string, from: number, max: number, display: boolean): number {
  let pos = from;
  while (pos < max) {
    const code = text.charCodeAt(pos);
    if (code === 0x5c) {
      pos += 2;
      continue;
    }
    if (code === 0x24) {
      const doubled = pos + 1 < max && text.charCodeAt(pos + 1) === 0x24;
      if (display) {
        if (doubled) {
          return pos;
        }
      } else if (doubled) {
        pos += 2;
        continue;
      } else if (!isInlineSpace(text.charCodeAt(pos - 1))) {
        return pos;
      }
    }
    pos += 1;
  }
  return -1;
}

function isInlineSpace(code: number): boolean {
  return code === 0x20 || code === 0x09;
}

/** An odd run of backslashes hides this character. */
function isEscaped(text: string, index: number): boolean {
  let slashes = 0;
  let cursor = index - 1;
  while (cursor >= 0 && text.charCodeAt(cursor) === 0x5c) {
    slashes += 1;
    cursor -= 1;
  }
  return slashes % 2 === 1;
}

/** Fail at startup in dev if formula detection drifts from the preview rules. */
function checkKatexComplete(): void {
  if (katexCommands.length < 100) {
    throw new Error("katex complete failed: the command list should be wider than the guide");
  }
  if (commonKatexCommands.length !== 10) {
    throw new Error("katex complete failed: a bare backslash should offer ten commands");
  }

  const closed = "$\\frac{a}{b}$";
  if (!cursorInClosedMath(closed, 3)) {
    throw new Error("katex complete failed: a closed inline formula should count");
  }
  if (cursorInClosedMath(closed, 0) || cursorInClosedMath(closed, closed.length)) {
    throw new Error("katex complete failed: the dollars themselves are outside");
  }
  if (cursorInClosedMath("$\\frac", 3)) {
    throw new Error("katex complete failed: an unclosed opener should not count");
  }
  if (cursorInClosedMath("$ x$", 2)) {
    throw new Error("katex complete failed: a spaced dollar is text");
  }

  const fenced = ["```latex", "$$\\frac{a}{b}$$", "```"].join("\n");
  if (cursorInClosedMath(fenced, fenced.indexOf("\\frac") + 1)) {
    throw new Error("katex complete failed: a fenced formula stays code");
  }

  const block = ["$$", "\\begin{aligned}", "x + y &= 10", "\\end{aligned}", "$$"].join("\n");
  const inside = block.indexOf("x + y") + 1;
  if (!cursorInClosedMath(block, inside)) {
    throw new Error("katex complete failed: a closed display block should count");
  }
  if (cursorInClosedMath("$$\n\\frac{a}{b}", 5)) {
    throw new Error("katex complete failed: an unclosed display block should not count");
  }
  if (cursorInClosedMath("plain \\frac text", 8)) {
    throw new Error("katex complete failed: prose should not count");
  }
}

if (import.meta.env.DEV) {
  checkKatexComplete();
}
