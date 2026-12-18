/** One preview block, measured from the top of the pane's content. */
export type SourceBlock = {
  /** First source line, 1-based, inclusive. */
  start: number;
  /** Last source line, 1-based, inclusive. */
  end: number;
  /** Distance from the top of the pane content to the block. */
  top: number;
  /** Block height in pixels. */
  height: number;
};

/**
Scroll offset that puts `line` at the top of the preview content.
`maxScroll` is the pane's scrollHeight minus its clientHeight.
*/
export function scrollTopForLine(line: number, blocks: SourceBlock[], maxScroll: number): number {
  const match = tightestBlock(line, blocks);
  if (match) {
    return clampScroll(offsetInsideBlock(line, match), maxScroll);
  }
  return clampScroll(offsetInGap(line, blocks), maxScroll);
}

/** The smallest block that contains the line. A later tie wins, so a child beats its parent. */
function tightestBlock(line: number, blocks: SourceBlock[]): SourceBlock | null {
  let chosen: SourceBlock | null = null;
  for (const block of blocks) {
    const containsLine = block.start <= line && line <= block.end;
    if (!containsLine) {
      continue;
    }
    if (!chosen) {
      chosen = block;
      continue;
    }
    const chosenSpan = chosen.end - chosen.start;
    const blockSpan = block.end - block.start;
    if (blockSpan <= chosenSpan) {
      chosen = block;
    }
  }
  return chosen;
}

/** The first line of a block sits at its top. The last line sits one slice above the bottom. */
function offsetInsideBlock(line: number, block: SourceBlock): number {
  const lineCount = block.end - block.start + 1;
  const linesAbove = line - block.start;
  const fraction = linesAbove / lineCount;
  return block.top + fraction * block.height;
}

/** A blank line moves between the previous block's bottom and the next block's top. */
function offsetInGap(line: number, blocks: SourceBlock[]): number {
  let previous: SourceBlock | null = null;
  let next: SourceBlock | null = null;
  for (const block of blocks) {
    if (block.end < line) {
      previous = block;
    }
    if (!next && block.start > line) {
      next = block;
    }
  }

  if (previous && next) {
    const previousBottom = previous.top + previous.height;
    const gapLines = next.start - previous.end;
    const linesIntoGap = line - previous.end;
    const fraction = linesIntoGap / gapLines;
    return previousBottom + fraction * (next.top - previousBottom);
  }
  if (previous) {
    return previous.top + previous.height;
  }
  if (next) {
    return next.top;
  }
  return 0;
}

/**
Source line that sits at `offset` in the preview.
The inverse of scrollTopForLine, before the pane clamps the offset.
*/
export function lineForScrollTop(offset: number, blocks: SourceBlock[]): number {
  if (blocks.length === 0) {
    return 1;
  }
  const match = tightestBlockAt(offset, blocks);
  if (match) {
    return lineInsideBlock(offset, match);
  }
  return lineInGap(offset, blocks);
}

/** The smallest block whose box contains the offset. A later tie wins, so a child beats its parent. */
function tightestBlockAt(offset: number, blocks: SourceBlock[]): SourceBlock | null {
  let chosen: SourceBlock | null = null;
  for (const block of blocks) {
    const containsOffset = block.top <= offset && offset < block.top + block.height;
    if (!containsOffset) {
      continue;
    }
    if (!chosen) {
      chosen = block;
      continue;
    }
    const chosenSpan = chosen.end - chosen.start;
    const blockSpan = block.end - block.start;
    if (blockSpan <= chosenSpan) {
      chosen = block;
    }
  }
  return chosen;
}

/** The same fraction scrollTopForLine used, rounded back to a line inside the block. */
function lineInsideBlock(offset: number, block: SourceBlock): number {
  const lineCount = block.end - block.start + 1;
  if (block.height === 0) {
    return block.start;
  }
  const fraction = (offset - block.top) / block.height;
  return clampLine(Math.round(block.start + fraction * lineCount), block.start, block.end);
}

/** A blank line sits between the previous block's bottom and the next block's top. */
function lineInGap(offset: number, blocks: SourceBlock[]): number {
  let previous: SourceBlock | null = null;
  let next: SourceBlock | null = null;
  for (const block of blocks) {
    const bottom = block.top + block.height;
    if (bottom <= offset && (!previous || bottom >= previous.top + previous.height)) {
      previous = block;
    }
    if (block.top > offset && (!next || block.top < next.top)) {
      next = block;
    }
  }

  if (previous && next) {
    const previousBottom = previous.top + previous.height;
    const gap = next.top - previousBottom;
    const gapLines = next.start - previous.end;
    if (gap === 0) {
      return previous.end;
    }
    const fraction = (offset - previousBottom) / gap;
    return Math.round(previous.end + fraction * gapLines);
  }
  if (previous) {
    return previous.end;
  }
  if (next) {
    return next.start;
  }
  return 1;
}

function clampLine(line: number, start: number, end: number): number {
  if (line < start) {
    return start;
  }
  if (line > end) {
    return end;
  }
  return line;
}

function clampScroll(offset: number, maxScroll: number): number {
  const upper = maxScroll < 0 ? 0 : maxScroll;
  if (offset < 0) {
    return 0;
  }
  if (offset > upper) {
    return upper;
  }
  return offset;
}

/**
Read each marked block's position inside the preview pane.
ponytail: measures every block on each scroll. Fine for a notebook; if a long file stutters, cache the tops until the preview HTML changes.
*/
export function measurePreviewBlocks(preview: HTMLElement, pane: HTMLElement): SourceBlock[] {
  const paneRect = pane.getBoundingClientRect();
  const paddingTop = panePaddingTop(pane);
  const marked = preview.querySelectorAll("[data-line]");
  const blocks: SourceBlock[] = [];

  for (const node of marked) {
    if (!(node instanceof HTMLElement)) {
      continue;
    }
    const start = Number(node.dataset.line);
    const end = Number(node.dataset.lineEnd);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
      continue;
    }
    const element = blockBox(node);
    const rect = element.getBoundingClientRect();
    const top = rect.top - paneRect.top + pane.scrollTop - paddingTop;
    blocks.push({
      start,
      end,
      top,
      height: rect.height,
    });
  }

  return blocks;
}

/** Fenced code stores the line on the inner code element. The pre is the block. */
function blockBox(node: HTMLElement): HTMLElement {
  const parent = node.parentElement;
  if (node.tagName === "CODE" && parent instanceof HTMLElement && parent.tagName === "PRE") {
    return parent;
  }
  return node;
}

function panePaddingTop(pane: HTMLElement): number {
  const value = Number.parseFloat(getComputedStyle(pane).paddingTop);
  if (Number.isFinite(value)) {
    return value;
  }
  return 0;
}

/** Fail at startup in dev if the scroll math drifts. */
function checkScrollMath(): void {
  const blocks: SourceBlock[] = [
    { start: 1, end: 1, top: 0, height: 20 },
    { start: 3, end: 5, top: 40, height: 60 },
  ];
  assertScroll(scrollTopForLine(1, blocks, 1000), 0, "start of a block");
  assertScroll(scrollTopForLine(4, blocks, 1000), 60, "middle line of a block");
  assertScroll(scrollTopForLine(2, blocks, 1000), 30, "blank line between blocks");
  assertScroll(scrollTopForLine(5, blocks, 1000), 80, "last line of a block");

  const nested: SourceBlock[] = [
    { start: 3, end: 5, top: 0, height: 90 },
    { start: 4, end: 4, top: 30, height: 20 },
  ];
  assertScroll(scrollTopForLine(4, nested, 1000), 30, "inner block wins");
  assertScroll(scrollTopForLine(5, blocks, 50), 50, "clamped to the pane");

  assertRoundTrip(1, blocks, "start of a block");
  assertRoundTrip(4, blocks, "middle line of a block");
  assertRoundTrip(2, blocks, "blank line between blocks");
  assertRoundTrip(5, blocks, "last line of a block");
  assertRoundTrip(4, nested, "inner block wins");
  assertScrollLine(lineForScrollTop(50, blocks), 4, "clamped edge sits on an earlier line");
}

function assertScroll(actual: number, expected: number, label: string): void {
  if (actual !== expected) {
    throw new Error(`scrollTopForLine failed: ${label} (got ${actual}, want ${expected})`);
  }
}

/** Line to scroll and back. maxScroll stays loose so the pane does not clip the offset. */
function assertRoundTrip(line: number, blocks: SourceBlock[], label: string): void {
  const top = scrollTopForLine(line, blocks, 1000);
  const back = lineForScrollTop(top, blocks);
  if (back !== line) {
    throw new Error(`scroll round trip failed: ${label} (line ${line} -> ${top} -> ${back})`);
  }
}

function assertScrollLine(actual: number, expected: number, label: string): void {
  if (actual !== expected) {
    throw new Error(`lineForScrollTop failed: ${label} (got ${actual}, want ${expected})`);
  }
}

if (import.meta.env.DEV) {
  checkScrollMath();
}
