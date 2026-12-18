/** The keys that change the shared editor and preview font scale. */
export type ZoomKey = {
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  key: string;
  code: string;
};

const minPercent = 50;
const maxPercent = 200;
const step = 10;
const basePercent = 100;

/**
Next font percent for a key, or null when the key is not a zoom shortcut.
At a cap the current percent comes back, so the caller can still block window zoom.
*/
export function nextFontPercent(current: number, event: ZoomKey): number | null {
  if (!event.ctrlKey || event.altKey || event.metaKey) {
    return null;
  }
  if (isZoomIn(event)) {
    return stepPercent(current, step);
  }
  if (isZoomOut(event)) {
    return stepPercent(current, -step);
  }
  if (isZoomReset(event)) {
    return basePercent;
  }
  return null;
}

function stepPercent(current: number, delta: number): number {
  const next = current + delta;
  if (next < minPercent) {
    return minPercent;
  }
  if (next > maxPercent) {
    return maxPercent;
  }
  return next;
}

/** Plus, the numeric plus, or Shift on the Spanish plus key (that key reports *). */
function isZoomIn(event: ZoomKey): boolean {
  if (event.code === "NumpadAdd" || event.key === "+") {
    return true;
  }
  return event.shiftKey && event.code === "BracketRight" && event.key === "*";
}

function isZoomOut(event: ZoomKey): boolean {
  return event.code === "NumpadSubtract" || event.key === "-";
}

function isZoomReset(event: ZoomKey): boolean {
  if (event.shiftKey) {
    return false;
  }
  return event.code === "Numpad0" || event.key === "0";
}

/** Fail at startup in dev if a zoom chord maps to the wrong percent. */
function checkFontZoom(): void {
  const plus = key({ key: "+", code: "BracketRight" });
  assertZoom(nextFontPercent(100, plus), 110, "plus steps up");
  assertZoom(nextFontPercent(200, plus), 200, "plus stops at 200");
  assertZoom(nextFontPercent(100, key({ key: "+", code: "NumpadAdd" })), 110, "numeric plus");

  const spanish = key({ shiftKey: true, key: "*", code: "BracketRight" });
  assertZoom(nextFontPercent(100, spanish), 110, "shift on the Spanish plus key");
  const digitEight = key({ shiftKey: true, key: "*", code: "Digit8" });
  assertZoom(nextFontPercent(100, digitEight), null, "shift+8 is not zoom");

  const minus = key({ key: "-", code: "Minus" });
  assertZoom(nextFontPercent(60, minus), 50, "minus steps down");
  assertZoom(nextFontPercent(50, minus), 50, "minus stops at 50");
  assertZoom(nextFontPercent(100, key({ key: "-", code: "NumpadSubtract" })), 90, "numeric minus");

  assertZoom(nextFontPercent(140, key({ key: "0", code: "Digit0" })), 100, "zero resets");
  assertZoom(nextFontPercent(140, key({ key: "0", code: "Numpad0" })), 100, "numeric zero resets");
  assertZoom(nextFontPercent(100, key({ altKey: true, key: "+", code: "BracketRight" })), null, "alt is left alone");
}

function key(patch: Partial<ZoomKey>): ZoomKey {
  return {
    ctrlKey: true,
    altKey: false,
    metaKey: false,
    shiftKey: false,
    key: "",
    code: "",
    ...patch,
  };
}

function assertZoom(actual: number | null, expected: number | null, label: string): void {
  if (actual !== expected) {
    throw new Error(`nextFontPercent failed: ${label} (got ${actual}, want ${expected})`);
  }
}

if (import.meta.env.DEV) {
  checkFontZoom();
}
