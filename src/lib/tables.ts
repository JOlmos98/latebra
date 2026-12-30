/** Why a table action left the note unchanged. */
export type TableFail = "notInTable" | "cannotDeleteHeader";

/** New note text and caret after a table action. */
export type TableEdit = {
  text: string;
  cursor: number;
};

/** A successful edit, or the reason the note stayed as it was. */
export type TableResult = TableEdit | { fail: TableFail };

/** Inclusive 0-based line range of one Markdown table. */
type TableBlock = {
  start: number;
  end: number;
};

/** One cell inside a table line, without the surrounding pipes. */
type CellRange = {
  start: number;
  end: number;
};

const newTableLines = ["|  |  |", "| --- | --- |", "|  |  |"];

/** True when the action could not change the note. */
export function tableFailed(result: TableResult): result is { fail: TableFail } {
  return "fail" in result;
}

/**
Insert a 2-column table at the cursor line.
Inside a table, the new block goes after that table.
*/
export function createTable(text: string, line: number, offset: number): TableResult {
  const lines = splitLines(text);
  const index = clampLine(lines, line);
  const fence = fenceMask(lines);
  const table = tableAt(lines, fence, index);

  let insertAt = index + 1;
  let replaceCount = 0;
  if (table) {
    insertAt = table.end + 1;
  } else if (lines[index].trim() === "") {
    insertAt = index;
    replaceCount = 1;
  }

  const placed = placeTable(lines, insertAt, replaceCount);
  const headerAt = placed.tableStart;
  const cursor = lineStartOffset(placed.lines, headerAt) + 2;
  return { text: placed.lines.join("\n"), cursor };
}

/** Insert an empty row under the current table line. */
export function insertTableRow(text: string, line: number, offset: number): TableResult {
  const found = requireTable(text, line);
  if ("fail" in found) {
    return found;
  }

  const columns = columnCount(found.lines[found.table.start]);
  const row = emptyRow(columns);
  let insertAt = found.index + 1;
  if (found.index <= found.table.start + 1) {
    insertAt = found.table.start + 2;
  }

  const next = found.lines.slice();
  next.splice(insertAt, 0, row);
  const cursor = lineStartOffset(next, insertAt) + 2;
  return { text: next.join("\n"), cursor };
}

/** Add an empty column at the end of the current table. */
export function addTableColumn(text: string, line: number, offset: number): TableResult {
  const found = requireTable(text, line);
  if ("fail" in found) {
    return found;
  }

  const next = found.lines.slice();
  for (let index = found.table.start; index <= found.table.end; index++) {
    const cell = index === found.table.start + 1 ? "---" : " ";
    next[index] = appendCell(next[index], cell);
  }

  const cursor = lineStartOffset(next, found.index) + clampOffset(next[found.index], offset);
  return { text: next.join("\n"), cursor };
}

/** Delete the current data row. Header and separator stay. */
export function deleteTableRow(text: string, line: number, offset: number): TableResult {
  const found = requireTable(text, line);
  if ("fail" in found) {
    return found;
  }
  if (found.index <= found.table.start + 1) {
    return { fail: "cannotDeleteHeader" };
  }

  const next = found.lines.slice();
  next.splice(found.index, 1);
  let cursorLine = found.index;
  if (cursorLine >= next.length) {
    cursorLine = next.length - 1;
  }
  if (cursorLine < 0) {
    return { text: "", cursor: 0 };
  }
  const cursor = lineStartOffset(next, cursorLine) + clampOffset(next[cursorLine], 0);
  return { text: next.join("\n"), cursor };
}

/** Cycle the current column: left, center, right, left. */
export function alignTableColumn(text: string, line: number, offset: number): TableResult {
  const found = requireTable(text, line);
  if ("fail" in found) {
    return found;
  }

  const header = found.lines[found.table.start];
  const columns = columnCount(header);
  let column = columnAt(found.lines[found.index], offset);
  if (column >= columns) {
    column = columns - 1;
  }
  if (column < 0) {
    column = 0;
  }

  const separatorIndex = found.table.start + 1;
  const separator = found.lines[separatorIndex];
  const current = cellText(separator, column);
  const next = found.lines.slice();
  next[separatorIndex] = writeCell(separator, column, nextAlign(current));

  const cursor = lineStartOffset(next, found.index) + clampOffset(next[found.index], offset);
  return { text: next.join("\n"), cursor };
}

/** Split a note into lines. An empty note is one empty line. */
function splitLines(text: string): string[] {
  return text.split("\n");
}

/** 0-based line index, kept inside the document. */
function clampLine(lines: string[], line: number): number {
  if (lines.length === 0) {
    return 0;
  }
  const index = line - 1;
  if (index < 0) {
    return 0;
  }
  if (index >= lines.length) {
    return lines.length - 1;
  }
  return index;
}

/** Offset kept inside the line. */
function clampOffset(line: string, offset: number): number {
  if (offset < 0) {
    return 0;
  }
  if (offset > line.length) {
    return line.length;
  }
  return offset;
}

/** Character offset of the start of a 0-based line. */
function lineStartOffset(lines: string[], lineIndex: number): number {
  let offset = 0;
  for (let index = 0; index < lineIndex; index++) {
    offset += lines[index].length + 1;
  }
  return offset;
}

/**
Lines inside a ``` or ~~~ fence, including the fence lines.
ponytail: only top-level tables. A table inside a quote or a list is left alone.
*/
function fenceMask(lines: string[]): boolean[] {
  const inside: boolean[] = [];
  let fenceChar = "";
  let fenceSize = 0;

  for (const line of lines) {
    const mark = fenceMark(line);
    if (fenceChar === "") {
      if (mark) {
        fenceChar = mark.char;
        fenceSize = mark.size;
        inside.push(true);
      } else {
        inside.push(false);
      }
      continue;
    }

    inside.push(true);
    if (mark && mark.char === fenceChar && mark.size >= fenceSize) {
      fenceChar = "";
      fenceSize = 0;
    }
  }
  return inside;
}

/** Opening or closing fence on this line, or null. */
function fenceMark(line: string): { char: string; size: number } | null {
  const match = /^ {0,3}(`{3,}|~{3,})/.exec(line);
  if (!match) {
    return null;
  }
  const mark = match[1];
  return { char: mark[0], size: mark.length };
}

/** A table line has a pipe and is not inside a fence. */
function looksLikeTableLine(line: string, inFence: boolean): boolean {
  return !inFence && line.includes("|");
}

/** GFM separator cells: ---, :---, ---:, or :---:. */
function isDelimiterLine(line: string): boolean {
  const cells = splitCells(line);
  if (cells.length === 0) {
    return false;
  }
  for (const cell of cells) {
    if (!/^:?-+:?$/.test(cell)) {
      return false;
    }
  }
  return true;
}

/** Table that covers this line, or null. */
function tableAt(lines: string[], fence: boolean[], index: number): TableBlock | null {
  if (index < 0 || index >= lines.length) {
    return null;
  }
  if (!looksLikeTableLine(lines[index], fence[index])) {
    return null;
  }

  let start = index;
  while (start > 0 && looksLikeTableLine(lines[start - 1], fence[start - 1])) {
    start--;
  }
  let end = index;
  while (end + 1 < lines.length && looksLikeTableLine(lines[end + 1], fence[end + 1])) {
    end++;
  }
  if (end - start + 1 < 2) {
    return null;
  }
  if (!isDelimiterLine(lines[start + 1])) {
    return null;
  }
  return { start, end };
}

/** Lines, fence mask, and table at the cursor, or notInTable. */
function requireTable(
  text: string,
  line: number,
): { lines: string[]; index: number; table: TableBlock } | { fail: TableFail } {
  const lines = splitLines(text);
  const index = clampLine(lines, line);
  const table = tableAt(lines, fenceMask(lines), index);
  if (!table) {
    return { fail: "notInTable" };
  }
  return { lines, index, table };
}

/** Put the new table at insertAt, with a blank line when a neighbour has text. */
function placeTable(
  lines: string[],
  insertAt: number,
  replaceCount: number,
): { lines: string[]; tableStart: number } {
  const before = insertAt > 0 ? lines[insertAt - 1] : null;
  const afterIndex = insertAt + replaceCount;
  const after = afterIndex < lines.length ? lines[afterIndex] : null;

  const block: string[] = [];
  if (before !== null && before.trim() !== "") {
    block.push("");
  }
  const tableStart = insertAt + block.length;
  for (const row of newTableLines) {
    block.push(row);
  }
  if (after !== null && after.trim() !== "") {
    block.push("");
  }

  const next = lines.slice();
  next.splice(insertAt, replaceCount, ...block);
  return { lines: next, tableStart };
}

/** Cells of a table line, trimmed. */
function splitCells(line: string): string[] {
  const ranges = cellRanges(line);
  const cells: string[] = [];
  for (const range of ranges) {
    cells.push(line.slice(range.start, range.end).trim());
  }
  return cells;
}

/** How many cells the header has. At least one. */
function columnCount(header: string): number {
  const count = cellRanges(header).length;
  if (count < 1) {
    return 1;
  }
  return count;
}

/** Empty body row with this many columns. */
function emptyRow(columns: number): string {
  let row = "|";
  for (let index = 0; index < columns; index++) {
    row += "  |";
  }
  return row;
}

/**
Cell ranges of a table line.
A leading pipe starts the first cell. A trailing pipe does not add an empty cell.
*/
function cellRanges(line: string): CellRange[] {
  const pipes: number[] = [];
  for (let index = 0; index < line.length; index++) {
    if (line[index] === "\\") {
      index++;
      continue;
    }
    if (line[index] === "|") {
      pipes.push(index);
    }
  }

  if (pipes.length === 0) {
    return [{ start: 0, end: line.length }];
  }

  const ranges: CellRange[] = [];
  const startsWithPipe = line.slice(0, pipes[0]).trim() === "";
  if (!startsWithPipe) {
    ranges.push({ start: 0, end: pipes[0] });
  }
  for (let pipe = 0; pipe < pipes.length - 1; pipe++) {
    ranges.push({ start: pipes[pipe] + 1, end: pipes[pipe + 1] });
  }

  const lastPipe = pipes[pipes.length - 1];
  const after = line.slice(lastPipe + 1);
  if (after.trim() !== "") {
    ranges.push({ start: lastPipe + 1, end: line.length });
  }
  if (ranges.length === 0) {
    return [{ start: 0, end: line.length }];
  }
  return ranges;
}

/** Trimmed text of one cell, or empty when the column is missing. */
function cellText(line: string, column: number): string {
  const ranges = cellRanges(line);
  const range = ranges[column];
  if (!range) {
    return "";
  }
  return line.slice(range.start, range.end).trim();
}

/** Rewrite one cell and leave the rest of the line as it was. */
function writeCell(line: string, column: number, value: string): string {
  const ranges = cellRanges(line);
  const range = ranges[column];
  if (!range) {
    return line;
  }
  return line.slice(0, range.start) + " " + value + " " + line.slice(range.end);
}

/** Append one cell at the end of a table line. */
function appendCell(line: string, cell: string): string {
  const trimmedEnd = line.replace(/\s+$/, "");
  const trailing = line.slice(trimmedEnd.length);
  if (trimmedEnd.endsWith("|")) {
    return trimmedEnd + " " + cell + " |" + trailing;
  }
  return trimmedEnd + " | " + cell + " |" + trailing;
}

/**
Column of the caret.
Unescaped pipes to the left of the caret decide the cell. A missing caret uses column 0.
*/
function columnAt(line: string, offset: number): number {
  const limit = clampOffset(line, offset);
  let pipes = 0;
  for (let index = 0; index < limit; index++) {
    if (line[index] === "\\") {
      index++;
      continue;
    }
    if (line[index] === "|") {
      pipes++;
    }
  }

  const startsWithPipe = /^\s*\|/.test(line);
  let column = pipes;
  if (startsWithPipe) {
    column = pipes - 1;
  }
  if (column < 0) {
    return 0;
  }
  return column;
}

/** Next separator cell in the left, center, right cycle. */
function nextAlign(cell: string): string {
  const trimmed = cell.trim();
  const left = trimmed.startsWith(":");
  const right = trimmed.endsWith(":");
  if (left && right) {
    return "---:";
  }
  if (right) {
    return "---";
  }
  return ":---:";
}

/** Fail at startup in dev if a table action writes the wrong Markdown. */
function checkTables(): void {
  const sample = ["| Day | Pages |", "| --- | ---: |", "| Monday | 12 |"].join("\n");
  assertEdit(
    createTable("", 1, 0),
    ["|  |  |", "| --- | --- |", "|  |  |"].join("\n"),
    2,
    "an empty note gets a table",
  );
  assertEdit(
    createTable("Hello", 1, 0),
    ["Hello", "", "|  |  |", "| --- | --- |", "|  |  |"].join("\n"),
    "Hello\n\n".length + 2,
    "a paragraph keeps a blank line before the table",
  );
  assertEdit(
    createTable(sample, 3, 2),
    [sample, "", "|  |  |", "| --- | --- |", "|  |  |"].join("\n"),
    (sample + "\n\n").length + 2,
    "a new table goes after the current table",
  );

  const fenced = ["```", "| not | a table |", "| --- | --- |", "```"].join("\n");
  assertFail(insertTableRow(fenced, 2, 2), "notInTable", "pipes inside a fence are not a table");

  assertEdit(
    insertTableRow(sample, 2, 2),
    ["| Day | Pages |", "| --- | ---: |", "|  |  |", "| Monday | 12 |"].join("\n"),
    ["| Day | Pages |", "| --- | ---: |", ""].join("\n").length + 2,
    "a row under the separator goes under the separator",
  );
  assertEdit(
    insertTableRow(sample, 1, 2),
    ["| Day | Pages |", "| --- | ---: |", "|  |  |", "| Monday | 12 |"].join("\n"),
    ["| Day | Pages |", "| --- | ---: |", ""].join("\n").length + 2,
    "a row under the header goes under the separator",
  );
  assertEdit(
    insertTableRow(sample, 3, 2),
    ["| Day | Pages |", "| --- | ---: |", "| Monday | 12 |", "|  |  |"].join("\n"),
    ["| Day | Pages |", "| --- | ---: |", "| Monday | 12 |", ""].join("\n").length + 2,
    "a row under a data line goes under that line",
  );
  assertFail(insertTableRow("plain", 1, 0), "notInTable", "insert row outside a table");

  assertEdit(
    addTableColumn(sample, 3, 2),
    ["| Day | Pages |   |", "| --- | ---: | --- |", "| Monday | 12 |   |"].join("\n"),
    ["| Day | Pages |   |", "| --- | ---: | --- |", ""].join("\n").length + 2,
    "add column at the end",
  );

  assertEdit(
    deleteTableRow(sample, 3, 2),
    ["| Day | Pages |", "| --- | ---: |"].join("\n"),
    ["| Day | Pages |", ""].join("\n").length,
    "deleting the last data row leaves header and separator",
  );
  assertFail(deleteTableRow(sample, 1, 2), "cannotDeleteHeader", "the header stays");

  assertEdit(
    alignTableColumn(sample, 3, 2),
    ["| Day | Pages |", "| :---: | ---: |", "| Monday | 12 |"].join("\n"),
    ["| Day | Pages |", "| :---: | ---: |", ""].join("\n").length + 2,
    "the first column cycles from left to center",
  );

  const escaped = ["| a \\| b | c |", "| --- | --- |", "| 1 | 2 |"].join("\n");
  const alignedEscaped = alignTableColumn(escaped, 3, 3);
  if (tableFailed(alignedEscaped) || !alignedEscaped.text.includes("| :---: | --- |")) {
    throw new Error("tables failed: an escaped pipe stays in the first column");
  }
}

function assertEdit(result: TableResult, text: string, cursor: number, label: string): void {
  if (tableFailed(result)) {
    throw new Error(`tables failed: ${label} (${result.fail})`);
  }
  if (result.text !== text || result.cursor !== cursor) {
    throw new Error(
      `tables failed: ${label} (got ${JSON.stringify(result)}, want ${JSON.stringify({ text, cursor })})`,
    );
  }
}

function assertFail(result: TableResult, fail: TableFail, label: string): void {
  if (!tableFailed(result) || result.fail !== fail) {
    throw new Error(`tables failed: ${label}`);
  }
}

if (import.meta.env.DEV) {
  checkTables();
}
