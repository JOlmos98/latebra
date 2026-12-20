import type { EditorState } from "@codemirror/state";

/** One open document. The editor state is empty until the tab has been shown. */
export type Tab = {
  id: string;
  path: string | null;
  text: string;
  savedText: string;
  dirty: boolean;
  editorState: EditorState | null;
  editorScroll: number;
  previewScroll: number;
};

let nextTabId = 1;

/**
The editor joins lines with `\n`.
A file that arrived with `\r\n` would otherwise look dirty as soon as the tab is stashed.
*/
export function tabText(text: string): string {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

/** A tab starts clean. The sample and a newly opened file both use this. */
export function createTab(text: string, path: string | null): Tab {
  const id = String(nextTabId);
  nextTabId += 1;
  const kept = tabText(text);
  return {
    id,
    path,
    text: kept,
    savedText: kept,
    dirty: false,
    editorState: null,
    editorScroll: 0,
    previewScroll: 0,
  };
}

/** Windows paths that differ only by case are the same file. */
export function samePath(left: string | null, right: string | null): boolean {
  if (!left || !right) {
    return false;
  }
  return left.toLowerCase() === right.toLowerCase();
}

/** The tab that already holds this path, if any. */
export function findTabByPath(tabs: Tab[], path: string): Tab | undefined {
  return tabs.find((tab) => samePath(tab.path, path));
}

/** Dirty means the text is not what was last kept. */
export function tabIsDirty(text: string, savedText: string): boolean {
  return text !== savedText;
}

/**
Close one tab and choose the neighbor that should become active.
The last tab is replaced by a blank one, so the window always has a document.
*/
export function closeTab(tabs: Tab[], id: string): { tabs: Tab[]; activeId: string } {
  const index = tabs.findIndex((tab) => tab.id === id);
  if (index < 0) {
    return { tabs, activeId: tabs[0]?.id ?? "" };
  }
  if (tabs.length === 1) {
    const blank = createTab("", null);
    return { tabs: [blank], activeId: blank.id };
  }
  const next = tabs.filter((tab) => tab.id !== id);
  const neighbor = next[index] ?? next[index - 1];
  return { tabs: next, activeId: neighbor.id };
}

/** Fail at startup in dev if path matching, dirty text, or the last close drift. */
function checkTabs(): void {
  const first = createTab("One", "C:\\Notes\\A.md");
  const second = createTab("Two", "C:\\Notes\\B.md");
  const tabs = [first, second];
  if (findTabByPath(tabs, "c:\\notes\\a.md")?.id !== first.id) {
    throw new Error("tabs failed: open path ignores case");
  }
  if (findTabByPath(tabs, "C:\\Notes\\C.md")) {
    throw new Error("tabs failed: missing path");
  }
  if (!tabIsDirty("changed", "saved") || tabIsDirty("same", "same")) {
    throw new Error("tabs failed: dirty text");
  }
  const windows = createTab("a\r\nb\rc", null);
  if (windows.text !== "a\nb\nc" || windows.savedText !== "a\nb\nc" || windows.dirty) {
    throw new Error("tabs failed: windows line endings stay clean");
  }
  const closed = closeTab(tabs, first.id);
  if (closed.tabs.length !== 1 || closed.activeId !== second.id) {
    throw new Error("tabs failed: close activates the neighbor");
  }
  const last = closeTab(closed.tabs, second.id);
  if (last.tabs.length !== 1 || last.tabs[0].path !== null || last.tabs[0].text !== "") {
    throw new Error("tabs failed: last close leaves a blank tab");
  }
}

if (import.meta.env.DEV && typeof window !== "undefined") {
  checkTabs();
}
