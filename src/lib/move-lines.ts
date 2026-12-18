import { EditorSelection, EditorState, type SelectionRange, type StateCommand } from "@codemirror/state";

/** Lines that trade places. Numbers start at 1. */
export type LineSwap = {
  start: number;
  end: number;
  neighbor: number;
};

/**
Which lines move, or null when the block is already at that edge.
Offsets are counted in the lines joined with `\n`.
The end offset may sit on the first character of the next line; that line stays put.
*/
export function lineSwap(
  lines: readonly string[],
  anchor: number,
  head: number,
  direction: -1 | 1,
): LineSwap | null {
  if (lines.length === 0) {
    return null;
  }
  const block = coveredLines(lines, anchor, head);
  if (direction < 0) {
    if (block.start === 1) {
      return null;
    }
    return { start: block.start, end: block.end, neighbor: block.start - 1 };
  }
  if (block.end === lines.length) {
    return null;
  }
  return { start: block.start, end: block.end, neighbor: block.end + 1 };
}

/** Move the selected lines up. One transaction, so undo undoes the whole jump. */
export const moveLinesUp: StateCommand = moveLines(-1);

/** Move the selected lines down. One transaction, so undo undoes the whole jump. */
export const moveLinesDown: StateCommand = moveLines(1);

function moveLines(direction: -1 | 1): StateCommand {
  return ({ state, dispatch }) => {
    const lines = documentLines(state);
    const blocks = mergeBlocks(lines, state.selection.ranges);
    const changes: { from: number; to?: number; insert?: string }[] = [];
    const shiftByRange = new Map<SelectionRange, number>();
    for (const block of blocks) {
      const swap = lineSwap(
        lines,
        lineOffset(lines, block.start),
        lineOffsetEnd(lines, block.end),
        direction,
      );
      if (!swap) {
        continue;
      }
      const neighbor = state.doc.line(swap.neighbor);
      const blockFrom = state.doc.line(swap.start).from;
      const blockTo = state.doc.line(swap.end).to;
      const size = neighbor.text.length + state.lineBreak.length;
      if (direction > 0) {
        changes.push(
          { from: blockTo, to: neighbor.to },
          { from: blockFrom, insert: neighbor.text + state.lineBreak },
        );
      } else {
        changes.push(
          { from: neighbor.from, to: blockFrom },
          { from: blockTo, insert: state.lineBreak + neighbor.text },
        );
      }
      const shift = direction > 0 ? size : -size;
      for (const range of block.ranges) {
        shiftByRange.set(range, shift);
      }
    }
    if (changes.length === 0) {
      return false;
    }
    const ranges = state.selection.ranges.map((range) => {
      const shift = shiftByRange.get(range) ?? 0;
      if (shift === 0) {
        return range;
      }
      return EditorSelection.range(range.anchor + shift, range.head + shift);
    });
    dispatch(
      state.update({
        changes,
        selection: EditorSelection.create(ranges, state.selection.mainIndex),
        scrollIntoView: true,
        userEvent: "move.line",
      }),
    );
    return true;
  };
}

type LineBlock = {
  start: number;
  end: number;
  ranges: SelectionRange[];
};

/** Touching selections count as one block, so two cursors on the same lines do not tear the text. */
function mergeBlocks(lines: readonly string[], ranges: readonly SelectionRange[]): LineBlock[] {
  const blocks: LineBlock[] = [];
  let upto = 0;
  for (const range of ranges) {
    const covered = coveredLines(lines, range.anchor, range.head);
    const previous = blocks[blocks.length - 1];
    if (previous && covered.start <= upto) {
      if (covered.end > previous.end) {
        previous.end = covered.end;
      }
      previous.ranges.push(range);
    } else {
      blocks.push({ start: covered.start, end: covered.end, ranges: [range] });
    }
    if (covered.end + 1 > upto) {
      upto = covered.end + 1;
    }
  }
  return blocks;
}

function documentLines(state: EditorState): string[] {
  const lines: string[] = [];
  for (let number = 1; number <= state.doc.lines; number++) {
    lines.push(state.doc.line(number).text);
  }
  return lines;
}

/** 1-based lines touched by the selection. A cursor on the next line's first character does not count. */
function coveredLines(
  lines: readonly string[],
  anchor: number,
  head: number,
): { start: number; end: number } {
  const from = Math.min(anchor, head);
  const to = Math.max(anchor, head);
  const starts = lineStarts(lines);
  let start = lineNumberAt(starts, from);
  let end = lineNumberAt(starts, to);
  if (anchor !== head && end > start && to === starts[end - 1]) {
    end -= 1;
  }
  return { start, end };
}

function lineStarts(lines: readonly string[]): number[] {
  const starts: number[] = [];
  let offset = 0;
  for (const line of lines) {
    starts.push(offset);
    offset += line.length + 1;
  }
  return starts;
}

function lineNumberAt(starts: readonly number[], offset: number): number {
  let index = 0;
  for (let i = 0; i < starts.length; i++) {
    if (starts[i] <= offset) {
      index = i;
    } else {
      break;
    }
  }
  return index + 1;
}

function lineOffset(lines: readonly string[], line: number): number {
  let offset = 0;
  for (let index = 0; index < line - 1; index++) {
    offset += lines[index].length + 1;
  }
  return offset;
}

function lineOffsetEnd(lines: readonly string[], line: number): number {
  return lineOffset(lines, line) + lines[line - 1].length;
}

/** Fail at startup in dev if a selection maps to the wrong lines. */
function checkLineSwap(): void {
  const lines = ["aa", "bb", "cc"];
  assertSwap(
    lineSwap(lines, 1, 4, 1),
    { start: 1, end: 2, neighbor: 3 },
    "a selection across two lines moves with the line below",
  );
  assertSwap(
    lineSwap(lines, 0, 3, 1),
    { start: 1, end: 1, neighbor: 2 },
    "a cursor at the start of the next line leaves that line out",
  );
  assertSwap(
    lineSwap(lines, 3, 0, 1),
    { start: 1, end: 1, neighbor: 2 },
    "the same cursor from the other end",
  );
  assertSwap(lineSwap(lines, 0, 0, -1), null, "the first line does not move up");
  assertSwap(lineSwap(lines, 6, 6, 1), null, "the last line does not move down");
}

function assertSwap(actual: LineSwap | null, expected: LineSwap | null, label: string): void {
  if (actual === expected) {
    return;
  }
  if (actual === null || expected === null) {
    throw new Error(`lineSwap failed: ${label} (got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)})`);
  }
  if (actual.start !== expected.start || actual.end !== expected.end || actual.neighbor !== expected.neighbor) {
    throw new Error(`lineSwap failed: ${label} (got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)})`);
  }
}

if (import.meta.env.DEV) {
  checkLineSwap();
}
