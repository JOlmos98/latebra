<script lang="ts">
  import { tick, untrack } from "svelte";
  import { EditorView } from "@codemirror/view";
  import { listen } from "@tauri-apps/api/event";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { openUrl } from "@tauri-apps/plugin-opener";
  import {
    applyKatexComplete,
    applyKatexCompleteToState,
    applyLineWrap,
    applyLineWrapToState,
    applySearchPhrases,
    applySpellcheck,
    applySpellcheckToState,
    applySearchPhrasesToState,
    createEditorState,
    mountEditor,
    openFind,
    openReplace,
    replaceDocument,
    katexGuide,
    sampleNote,
    setKatexComplete,
    setKatexCompletePickHandler,
    setLineWrap,
    setSearchLang,
    setSpellcheck,
    showEditorState,
  } from "$lib/editor";
  import { nextFontPercent } from "$lib/font-zoom";
  import {
    askUnsaved,
    createExampleNote,
    existingPaths,
    inApp,
    isNotePath,
    noteAlreadyOpen,
    openKatexGuide,
    openNote,
    pickSaveNote,
    readDroppedNote,
    readNote,
    takeOpenedPaths,
    writeNote,
    writeNoteQuiet,
  } from "$lib/files";
  import {
    applyNativeLanguage,
    languageChoices,
    readLanguage,
    saveLanguage,
    t,
    type Lang,
    type MessageKey,
  } from "$lib/i18n";
  import { version } from "../../package.json";
  import {
    type HeaderSource,
    type PageNumberFormat,
    type PageNumberPlace,
    type PdfFile,
    type Watermark,
    clampFontPt,
    clampMargin,
    defaultPdf,
    documentTitle,
    firstHeading,
    loadPdf,
    printBody,
    printPage,
    printNote,
    printPageCss,
    resolveHeader,
    savePdf,
  } from "$lib/pdf";
  import { destroyCharts, mountCharts, paperChartColors } from "$lib/charts";
  import { renderPreview, toggleTaskLine } from "$lib/preview";
  import {
    clampEditorShare,
    clampMarginX,
    countWords,
    defaultSettings,
    folderOf,
    forgetRecent,
    loadSettings,
    maxMarginX,
    minMarginX,
    rememberLatexRecent,
    rememberRecent,
    saveSettings,
    type LatexSuggest,
    type SettingsFile,
    type ViewMode,
  } from "$lib/settings";
  import IconFilePlus from "~icons/tabler/file-plus";
  import IconFolderOpen from "~icons/tabler/folder-open";
  import IconDeviceFloppy from "~icons/tabler/device-floppy";
  import IconFileExport from "~icons/tabler/file-export";
  import IconCopy from "~icons/tabler/copy";
  import IconFileTypePdf from "~icons/tabler/file-type-pdf";
  import IconFileDescription from "~icons/tabler/file-description";
  import IconSettings from "~icons/tabler/settings";
  import IconTable from "~icons/tabler/table";
  import {
    addTableColumn,
    alignTableColumn,
    createTable,
    deleteTableRow,
    insertTableRow,
    tableFailed,
    type TableFail,
    type TableResult,
  } from "$lib/tables";
  import { closeTab, createTab, findTabByPath, tabIsDirty, tabText, type Tab } from "$lib/tabs";
  import { measurePreviewBlocks, scrollTopForLine } from "$lib/scroll";
  import {
    type ColorKey,
    type CustomTheme,
    colorFields,
    colorsOnScreen,
    customStyle,
    darkName,
    isBuiltIn,
    latebraName,
    lightName,
    obsidianName,
    loadThemes,
    nextThemeName,
    parseColor,
    resolvedActive,
    saveThemes,
    themeKind,
  } from "$lib/theme";
  import "../app.css";

  /** Which pane is on screen. Split is how the window opens. */
  let mode = $state<ViewMode>("split");

  /** Editor width in Split, as a fraction of the workspace. Half at the start. Not saved. */
  let editorShare = $state(0.5);

  /** Both panes stay on screen. */
  function clampShare(share: number): number {
    if (share < 0.2) {
      return 0.2;
    }
    if (share > 0.8) {
      return 0.8;
    }
    return share;
  }

  /** Drag the bar. The editor takes the pointer's place in the workspace. */
  function dragSplit(event: PointerEvent) {
    const bar = event.currentTarget;
    if (!(bar instanceof HTMLElement)) {
      return;
    }
    const workspace = bar.parentElement;
    if (!workspace) {
      return;
    }
    bar.setPointerCapture(event.pointerId);
    const move = (ev: PointerEvent) => {
      const rect = workspace.getBoundingClientRect();
      if (rect.width <= 0) {
        return;
      }
      editorShare = clampShare((ev.clientX - rect.left) / rect.width);
    };
    const stop = () => {
      bar.removeEventListener("pointermove", move);
      bar.removeEventListener("pointerup", stop);
      bar.removeEventListener("pointercancel", stop);
      settings = { ...settings, editorShare };
      persistSettings();
    };
    bar.addEventListener("pointermove", move);
    bar.addEventListener("pointerup", stop);
    bar.addEventListener("pointercancel", stop);
  }

  /** Arrow keys nudge the editor by one step. */
  function keySplit(event: KeyboardEvent) {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      editorShare = clampShare(editorShare - 0.05);
      settings = { ...settings, editorShare };
      persistSettings();
      return;
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      editorShare = clampShare(editorShare + 0.05);
      settings = { ...settings, editorShare };
      persistSettings();
    }
  }

  /** Active theme name. Light, Dark, Obsidian, and Latebra are built in. Anything else is custom. */
  let activeTheme = $state(darkName);

  /** Custom themes from themes.json. Empty until the file is read. */
  let customThemes = $state<CustomTheme[]>([]);

  /** True after a local change, so a late load does not overwrite it. */
  let themeTouched = false;

  /** The open custom theme, when the active name is one of them. */
  let currentCustom = $derived(
    customThemes.find((theme) => theme.name === activeTheme) ?? null,
  );

  /** Names in the panel: built-ins first, then customs. */
  let themeNames = $derived([
    lightName,
    darkName,
    obsidianName,
    latebraName,
    ...customThemes.map((theme) => theme.name),
  ]);

  /** Theme panel. The button opens and closes it. */
  let themeOpen = $state(false);

  /** File menu. Starts closed. The File button opens and closes it. */
  let fileOpen = $state(false);

  /** UI language. Saved choice, or the system language on the first visit. */
  let lang = $state<Lang>(readLanguage());
  setSearchLang(readLanguage());

  /** Language panel. The language button opens and closes it. */
  let langOpen = $state(false);

  /** Table menu. The table icon opens and closes it. */
  let tableOpen = $state(false);

  /** Short table warning, or empty when none is on screen. */
  let tableNotice = $state("");

  /** Drops a pending table warning so a second one stays for a full few seconds. */
  let tableNoticeTimer: ReturnType<typeof setTimeout> | undefined;

  /** Saved PDF options. Defaults until pdf.json is read. */
  let pdfSettings = $state<PdfFile>({ ...defaultPdf });

  /** True after a local PDF save, so a late load does not overwrite it. */
  let pdfTouched = false;

  /** False in the app until pdf.json has been read, or the read has failed. */
  let pdfReady = $state(!inApp());

  /** Export dialog. Starts closed. */
  let pdfOpen = $state(false);

  /** Options shown in the dialog. Cancel throws this copy away. */
  let pdfDraft = $state<PdfFile>({ ...defaultPdf });

  /** Document name for this export. Not stored in pdf.json. */
  let pdfDocName = $state("");

  /** Heading color text before it is accepted. Null means show the draft hex. */
  let pdfColorDraft = $state<string | null>(null);

  /** Margin text before Print. */
  let pdfMarginDraft = $state("20");

  /** Font size text before Print. */
  let pdfFontDraft = $state("12");

  /** Saved window settings. Defaults until settings.json is read. */
  let settings = $state<SettingsFile>({ ...defaultSettings });

  /** True after a local settings change, so a late load does not overwrite it. */
  let settingsTouched = false;

  /** Settings dialog. Starts closed. */
  let settingsOpen = $state(false);

  /** Margin text in the settings dialog. */
  let marginXDraft = $state(String(defaultSettings.marginX));

  /** Built-in Light and Dark follow the UI language. Other names stay as stored. */
  function themeLabel(name: string): string {
    if (name === lightName) {
      return t(lang, "themeLight");
    }
    if (name === darkName) {
      return t(lang, "themeDark");
    }
    return name;
  }

  /** Color row label in the theme panel. */
  function colorLabel(key: ColorKey): string {
    const keys: Record<ColorKey, MessageKey> = {
      bg: "colorApp",
      editor: "colorEditor",
      preview: "colorPreview",
      text: "colorText",
      muted: "colorMuted",
      accent: "colorAccent",
      border: "colorBorder",
    };
    return t(lang, keys[key]);
  }

  /** Switch the chrome language and remember it. */
  function chooseLanguage(next: Lang) {
    lang = next;
    saveLanguage(next);
    langOpen = false;
    tableOpen = false;
    applySearchPhrasesEverywhere(next);
    applySpellcheckEverywhere(settings.spellcheck, next);
  }

  /** Put the search panel language on the live editor and on every saved tab. */
  function applySearchPhrasesEverywhere(next: Lang) {
    setSearchLang(next);
    if (editorView) {
      applySearchPhrases(editorView, next);
    }
    tabs = tabs.map((tab) => {
      if (!tab.editorState) {
        return tab;
      }
      return { ...tab, editorState: applySearchPhrasesToState(tab.editorState, next) };
    });
  }

  /** Text in a color field before it is accepted. Absent means show the saved hex. */
  let colorDrafts = $state<Partial<Record<ColorKey, string>>>({});

  /** Font field text before blur. Null means show the saved name. */
  let fontDraft = $state<string | null>(null);

  /** Name field text before blur. Null means show the saved name. */
  let nameDraft = $state<string | null>(null);

  /** Show the editor, the preview, or both. */
  function chooseMode(next: ViewMode) {
    mode = next;
    if (next === "preview") {
      tableOpen = false;
    }
    settings = { ...settings, mode: next };
    persistSettings();
  }

  /** Write themes.json. Startup does not call this. */
  function persistThemes() {
    themeTouched = true;
    saveThemes({ active: activeTheme, themes: customThemes }).catch(() => {});
  }

  /** Replace one custom theme. */
  function updateTheme(name: string, patch: Partial<CustomTheme>) {
    customThemes = customThemes.map((theme) => {
      if (theme.name !== name) {
        return theme;
      }
      return { ...theme, ...patch };
    });
  }

  /** Switch to a built-in or a custom theme and remember it. */
  function chooseTheme(name: string) {
    activeTheme = name;
    colorDrafts = {};
    fontDraft = null;
    nameDraft = null;
    persistThemes();
  }

  /** Copy the colors on screen into a new custom theme. */
  function createTheme() {
    const app = document.querySelector(".app");
    if (!app) {
      return;
    }
    const theme: CustomTheme = {
      name: nextThemeName(customThemes),
      ...colorsOnScreen(app),
    };
    customThemes = [...customThemes, theme];
    activeTheme = theme.name;
    colorDrafts = {};
    fontDraft = null;
    nameDraft = null;
    persistThemes();
  }

  /** Drop a custom theme. The one on screen falls back to Dark. */
  function deleteTheme(name: string) {
    customThemes = customThemes.filter((theme) => theme.name !== name);
    if (activeTheme === name) {
      activeTheme = darkName;
    }
    persistThemes();
  }

  /** Keep a typed name when it is free and not a built-in theme. */
  function leaveName(from: string) {
    const next = (nameDraft ?? from).trim();
    nameDraft = null;
    if (!next || next === from || isBuiltIn(next)) {
      return;
    }
    const taken = customThemes.some((theme) => theme.name === next);
    if (taken) {
      return;
    }
    updateTheme(from, { name: next });
    if (activeTheme === from) {
      activeTheme = next;
    }
    persistThemes();
  }

  /** Text shown in a color field. A draft wins while the field is being edited. */
  function colorText(theme: CustomTheme, key: ColorKey): string {
    const draft = colorDrafts[key];
    if (draft !== undefined) {
      return draft;
    }
    return theme[key];
  }

  /** Apply a color while it is being typed. An invalid value leaves the theme alone. */
  function typeColor(name: string, key: ColorKey, value: string) {
    colorDrafts = { ...colorDrafts, [key]: value };
    const parsed = parseColor(value);
    if (!parsed) {
      return;
    }
    updateTheme(name, { [key]: parsed });
  }

  /** Save a color when the field is left, if the text is a real color. */
  function leaveColor(name: string, key: ColorKey) {
    const draft = colorDrafts[key];
    const parsed = draft === undefined ? null : parseColor(draft);
    colorDrafts = { ...colorDrafts, [key]: undefined };
    if (!parsed) {
      return;
    }
    updateTheme(name, { [key]: parsed });
    persistThemes();
  }

  /** The picker always yields a color. Store it and forget any half-typed text. */
  function pickColor(name: string, key: ColorKey, value: string) {
    const parsed = parseColor(value);
    if (!parsed) {
      return;
    }
    colorDrafts = { ...colorDrafts, [key]: undefined };
    updateTheme(name, { [key]: parsed });
    persistThemes();
  }

  /** Show the font as it is typed. It is saved when the field is left. */
  function typeFont(name: string, value: string) {
    fontDraft = value;
    updateTheme(name, { font: value });
  }

  /** Save the font name. Blank falls back to Segoe UI in the stylesheet. */
  function leaveFont(name: string) {
    const value = (fontDraft ?? "").trim();
    fontDraft = null;
    updateTheme(name, { font: value });
    persistThemes();
  }

  /** Editor scroll moves the preview. Starts on. */
  let syncScroll = $state(true);

  /** Number preview headings. Starts off. */
  let numberHeadings = $state(false);

  /** Turn synced scrolling on or off and remember it. */
  function toggleSyncScroll() {
    syncScroll = !syncScroll;
    settings = { ...settings, syncScroll };
    persistSettings();
  }

  /** Turn heading numbers on or off and remember it. */
  function toggleNumberHeadings() {
    numberHeadings = !numberHeadings;
    settings = { ...settings, numberHeadings };
    persistSettings();
  }

  /** Open documents. The window starts on the welcome screen. */
  let tabs = $state.raw<Tab[]>([]);

  /** Tab shown in the editor, the preview, and the status bar. Empty on the welcome screen. */
  let activeId = $state("");

  /** The tab the rest of the window acts on. Absent when no document is open. */
  let activeTab = $derived(tabs.find((tab) => tab.id === activeId) ?? tabs[0]);

  /** True when a document is open. */
  let hasNote = $derived(tabs.length > 0);

  /** Set once a close has been accepted, so the next request does not ask again. */
  let closing = false;

  /** True while a file is dragged over the window. */
  let dropOver = $state(false);

  /** True after settings.json has been read, or the read has failed. */
  let settingsReady = false;

  /** Dropped note paths waiting for settings, or for the previous drop to finish. */
  let dropQueue: string[] = [];

  /** True while dropped notes are being opened, so a second drop waits its turn. */
  let dropBusy = false;

  /** File name for the save question, or Untitled when the note has no path. */
  function noteName(path: string | null): string {
    if (!path) {
      return t(lang, "untitled");
    }
    const parts = path.split(/[/\\]/);
    const name = parts[parts.length - 1];
    if (name) {
      return name;
    }
    return t(lang, "untitled");
  }

  /** Name offered by Save As. A new note starts as untitled.md. */
  function suggestedFileName(path: string | null): string {
    if (!path) {
      return "untitled.md";
    }
    return noteName(path);
  }

  /** Window title. A star marks text that is not what was last kept. */
  function windowTitle(name: string, dirty: boolean): string {
    if (dirty) {
      return `*${name} — Latebra`;
    }
    return `${name} — Latebra`;
  }

  /** Replace one tab in the list so the tab bar sees the change. */
  function writeTab(next: Tab) {
    tabs = tabs.map((tab) => (tab.id === next.id ? next : tab));
  }

  /** Record an edit on the tab that is on screen. */
  function onEditorChange(next: string) {
    const tab = activeTab;
    if (!tab) {
      return;
    }
    writeTab({
      ...tab,
      text: next,
      dirty: tabIsDirty(next, tab.savedText),
    });
  }

  /** Keep the editor state and both scrolls before leaving the active tab. */
  function stashActive() {
    const view = editorView;
    const tab = activeTab;
    if (!view || !tab) {
      return;
    }
    writeTab({
      ...tab,
      text: view.state.doc.toString(),
      dirty: tabIsDirty(view.state.doc.toString(), tab.savedText),
      editorState: view.state,
      editorScroll: view.scrollDOM.scrollTop,
      previewScroll: previewPane?.scrollTop ?? tab.previewScroll,
    });
  }

  /** Show a tab, restoring undo, cursor, and scroll when that tab has been open before. */
  function showTab(tab: Tab) {
    const view = editorView;
    if (!view) {
      return;
    }
    if (tab.editorState) {
      showEditorState(view, tab.editorState);
    } else {
      const state = createEditorState(tab.text, onEditorChange);
      writeTab({ ...tab, editorState: state });
      showEditorState(view, state);
    }
    previewHtml = renderPreview(tab.text, tab.path);
    view.scrollDOM.scrollTop = tab.editorScroll;
    if (previewPane) {
      previewPane.scrollTop = tab.previewScroll;
    }
    view.focus();
  }

  /** Switch to another open tab. */
  function activateTab(id: string) {
    if (id === activeId) {
      return;
    }
    stashActive();
    activeId = id;
    const tab = tabs.find((item) => item.id === id);
    if (!tab) {
      return;
    }
    showTab(tab);
  }

  /** Replace the active tab and start its undo history from that text. */
  function showNote(text: string, path: string | null) {
    const tab = activeTab;
    if (!tab) {
      return;
    }
    const kept = tabText(text);
    writeTab({
      ...tab,
      path,
      text: kept,
      savedText: kept,
      dirty: false,
      editorState: null,
      editorScroll: 0,
      previewScroll: 0,
    });
    const view = editorView;
    if (!view) {
      return;
    }
    replaceDocument(view, kept, onEditorChange);
    previewHtml = renderPreview(kept, path);
    view.focus();
  }

  /** Remember this path, its folder, and drop missing files from the list. */
  function rememberPath(path: string) {
    const folder = folderOf(path);
    settings = {
      ...settings,
      recentPaths: rememberRecent(settings.recentPaths, path),
      lastFolder: folder || settings.lastFolder,
    };
    persistSettings();
  }

  /** Keep only recent paths that still exist on disk. */
  async function pruneRecents() {
    const kept = await existingPaths(settings.recentPaths);
    if (kept.length === settings.recentPaths.length && kept.every((path, i) => path === settings.recentPaths[i])) {
      return;
    }
    settings = { ...settings, recentPaths: kept };
    persistSettings();
  }

  /** Show a newly opened tab once the editor host is on screen. */
  async function revealTab(tab: Tab) {
    await tick();
    if (editorView) {
      showTab(tab);
    }
  }

  /** Record a successful write on the tab that was saved, even if another tab is now visible. */
  function markSaved(id: string, text: string, path: string | null) {
    const current = tabs.find((item) => item.id === id);
    if (!current) {
      return;
    }
    writeTab({
      ...current,
      path,
      savedText: text,
      dirty: tabIsDirty(current.text, text),
    });
  }

  /** Write the active tab to its path, or ask for one when it has none. */
  async function saveCurrent(): Promise<boolean> {
    if (!inApp()) {
      return false;
    }
    const tab = activeTab;
    if (!tab) {
      return false;
    }
    if (!tab.path) {
      return saveAsCurrent();
    }
    const id = tab.id;
    const path = tab.path;
    const text = tab.text;
    try {
      await writeNote(path, text);
    } catch {
      return false;
    }
    markSaved(id, text, path);
    rememberPath(path);
    return true;
  }

  /** Ask for a path and write. A path already open in another tab is left alone. */
  async function saveAsCurrent(): Promise<boolean> {
    if (!inApp()) {
      return false;
    }
    const tab = activeTab;
    if (!tab) {
      return false;
    }
    const id = tab.id;
    const text = tab.text;
    let path: string | null;
    try {
      path = await pickSaveNote(suggestedFileName(tab.path), settings.lastFolder);
    } catch {
      return false;
    }
    if (!path) {
      return false;
    }
    const taken = findTabByPath(tabs, path);
    if (taken && taken.id !== id) {
      try {
        await noteAlreadyOpen();
      } catch {
        return false;
      }
      return false;
    }
    try {
      await writeNote(path, text);
    } catch {
      return false;
    }
    markSaved(id, text, path);
    rememberPath(path);
    return true;
  }

  /** True when the active tab may be replaced or closed. */
  async function confirmActive(): Promise<boolean> {
    const tab = activeTab;
    if (!tab || !tab.dirty) {
      return true;
    }
    if (!inApp()) {
      return true;
    }
    const choice = await askUnsaved(noteName(tab.path));
    if (choice === "cancel") {
      return false;
    }
    if (choice === "discard") {
      return true;
    }
    return saveCurrent();
  }

  /** Ask for a path, write an empty file, and open it. Cancel leaves the window as it was. */
  async function newNote() {
    if (!inApp()) {
      return;
    }
    let path: string | null;
    try {
      path = await pickSaveNote("untitled.md", settings.lastFolder);
    } catch {
      return;
    }
    if (!path) {
      return;
    }
    const existing = findTabByPath(tabs, path);
    if (existing) {
      try {
        await noteAlreadyOpen();
      } catch {
        return;
      }
      activateTab(existing.id);
      return;
    }
    try {
      await writeNote(path, "");
    } catch {
      return;
    }
    stashActive();
    const tab = createTab("", path);
    tabs = [...tabs, tab];
    activeId = tab.id;
    rememberPath(path);
    await revealTab(tab);
  }

  /** Open a file in a new tab, or focus the tab that already has it. */
  async function openFile() {
    if (!inApp()) {
      return;
    }
    let opened: Awaited<ReturnType<typeof openNote>>;
    try {
      opened = await openNote(settings.lastFolder);
    } catch {
      return;
    }
    if (!opened) {
      return;
    }
    await openOpenedNote(opened);
  }

  /** Put an already read note in a tab, or focus the tab that has it. */
  async function openOpenedNote(opened: { path: string; text: string }) {
    const existing = findTabByPath(tabs, opened.path);
    if (existing) {
      activateTab(existing.id);
      rememberPath(opened.path);
      return;
    }
    stashActive();
    const tab = createTab(opened.text, opened.path);
    tabs = [...tabs, tab];
    activeId = tab.id;
    rememberPath(opened.path);
    await revealTab(tab);
  }

  /** True when at least one dragged path is a note Latebra can open. */
  function dropHasNote(paths: string[]): boolean {
    return paths.some((path) => isNotePath(path));
  }

  /** Queue dropped notes and open them once settings are on screen. Folders stay out. */
  async function enqueueDroppedNotes(paths: string[]) {
    const notes = paths.filter((path) => isNotePath(path));
    if (notes.length === 0) {
      return;
    }
    let files: string[];
    try {
      files = await existingPaths(notes);
    } catch {
      return;
    }
    for (const path of files) {
      dropQueue.push(path);
    }
    await drainDroppedNotes();
  }

  /** Queue notes the system asked to open. A missing file stays in the queue so Open's error can show. */
  async function enqueueOpenedNotes(paths: string[]) {
    const notes = paths.filter((path) => isNotePath(path));
    if (notes.length === 0) {
      return;
    }
    for (const path of notes) {
      dropQueue.push(path);
    }
    await drainDroppedNotes();
  }

  /** Take paths queued in Rust and open them like a drop, without skipping missing files. */
  async function takeOpenedNotes() {
    if (!inApp()) {
      return;
    }
    let paths: string[];
    try {
      paths = await takeOpenedPaths();
    } catch {
      return;
    }
    await enqueueOpenedNotes(paths);
  }

  /** Open queued drops in order. A bad file shows an error and the rest continue. */
  async function drainDroppedNotes() {
    if (!settingsReady || dropBusy) {
      return;
    }
    dropBusy = true;
    try {
      while (dropQueue.length > 0) {
        const path = dropQueue.shift();
        if (!path) {
          break;
        }
        let opened: Awaited<ReturnType<typeof readDroppedNote>>;
        try {
          opened = await readDroppedNote(path);
        } catch {
          continue;
        }
        await openOpenedNote(opened);
      }
    } finally {
      dropBusy = false;
    }
    if (dropQueue.length > 0) {
      await drainDroppedNotes();
    }
  }

  /** Write the sample note to a free Untitled name in Documents and open it. */
  async function openExample() {
    if (!inApp()) {
      return;
    }
    let opened: Awaited<ReturnType<typeof createExampleNote>>;
    try {
      opened = await createExampleNote(sampleNote(lang));
    } catch {
      return;
    }
    await openOpenedNote(opened);
  }

  /** Open Documents/katex.md, creating it in the current language when it is missing. */
  async function openKatexGuideNote() {
    if (!inApp()) {
      return;
    }
    let opened: Awaited<ReturnType<typeof openKatexGuide>>;
    try {
      opened = await openKatexGuide(katexGuide(lang));
    } catch {
      return;
    }
    await openOpenedNote(opened);
  }

  /** Open a recent path. A missing file leaves the list. */
  async function openRecent(path: string) {
    if (!inApp()) {
      return;
    }
    const existing = findTabByPath(tabs, path);
    if (existing) {
      activateTab(existing.id);
      rememberPath(path);
      return;
    }
    let opened: Awaited<ReturnType<typeof readNote>>;
    try {
      opened = await readNote(path);
    } catch {
      settings = { ...settings, recentPaths: forgetRecent(settings.recentPaths, path) };
      persistSettings();
      return;
    }
    await openOpenedNote(opened);
  }

  /** Close one tab. The last tab returns to the welcome screen. */
  async function closeTabById(id: string) {
    if (id !== activeId) {
      activateTab(id);
    }
    const allowed = await confirmActive();
    if (!allowed) {
      return;
    }
    const closed = closeTab(tabs, id);
    tabs = closed.tabs;
    activeId = closed.activeId;
    if (tabs.length === 0) {
      previewHtml = "";
      tableOpen = false;
      return;
    }
    const tab = tabs.find((item) => item.id === activeId) ?? tabs[0];
    if (tab) {
      showTab(tab);
    }
  }

  /** Ask about every dirty tab, left to right. Cancel leaves the window open on the tab that was showing. */
  async function confirmCloseWindow(): Promise<boolean> {
    const returnId = activeId;
    const dirtyIds = tabs.filter((tab) => tab.dirty).map((tab) => tab.id);
    for (const id of dirtyIds) {
      activateTab(id);
      const allowed = await confirmActive();
      if (!allowed) {
        activateTab(returnId);
        return false;
      }
    }
    return true;
  }

  /** True for a second after the Markdown is on the clipboard. */
  let copied = $state(false);

  /** Drops a pending Copied! so a second copy keeps the label for a full second. */
  let copyTimer: ReturnType<typeof setTimeout> | undefined;

  /** Copy the open Markdown. A failed clipboard leaves the button as Copy. */
  function copyMarkdown() {
    const tab = activeTab;
    if (!tab) {
      return;
    }
    navigator.clipboard.writeText(tab.text).then(
      () => {
        copied = true;
        if (copyTimer !== undefined) {
          clearTimeout(copyTimer);
        }
        copyTimer = setTimeout(() => {
          copied = false;
          copyTimer = undefined;
        }, 1000);
      },
      () => {
        copied = false;
      },
    );
  }

  /** The editor stays mounted when Preview hides it, so undo and the cursor survive. */
  let editorHost: HTMLDivElement | undefined = $state();
  let editorView: EditorView | undefined;

  $effect(() => {
    const parent = editorHost;
    if (!parent) {
      return;
    }

    const view = mountEditor(parent, "", onEditorChange);
    editorView = view;
    untrack(() => {
      applyLineWrap(view, settings.lineWrap);
      applySpellcheck(view, settings.spellcheck, lang);
      applyKatexComplete(view, settings.latexSuggest, settings.latexRecentCommands);
      applySearchPhrases(view, lang);
      const tab = activeTab;
      if (tab) {
        showTab(tab);
      } else {
        view.focus();
      }
    });

    const followEditor = () => {
      alignPreview(previewHtml);
    };
    view.scrollDOM.addEventListener("scroll", followEditor);

    return () => {
      view.scrollDOM.removeEventListener("scroll", followEditor);
      view.destroy();
      editorView = undefined;
    };
  });

  $effect(() => {
    if (mode === "preview") {
      return;
    }
    editorView?.requestMeasure();
  });

  /** Shared editor and preview font, as a percent of 15px. Starts at 100. */
  let fontPercent = $state(100);

  /** Open find or replace on the current note. Preview first switches to split. */
  async function openNoteSearch(replace: boolean) {
    if (!hasNote || pdfOpen || settingsOpen) {
      return;
    }
    if (mode === "preview") {
      chooseMode("split");
      await tick();
    }
    const view = editorView;
    if (!view) {
      return;
    }
    if (replace) {
      openReplace(view);
      return;
    }
    openFind(view);
  }

  /** Show a table warning for a few seconds. A new warning restarts the timer. */
  function showTableNotice(fail: TableFail) {
    if (fail === "cannotDeleteHeader") {
      tableNotice = t(lang, "tableCannotDeleteHeader");
    } else {
      tableNotice = t(lang, "tableNotInTable");
    }
    if (tableNoticeTimer !== undefined) {
      clearTimeout(tableNoticeTimer);
    }
    tableNoticeTimer = setTimeout(() => {
      tableNotice = "";
      tableNoticeTimer = undefined;
    }, 3000);
  }

  /** Run one table action on the open note. Preview first switches to split. */
  async function runTableAction(action: "create" | "insertRow" | "addColumn" | "deleteRow" | "align") {
    tableOpen = false;
    if (!hasNote || pdfOpen || settingsOpen) {
      return;
    }
    if (mode === "preview") {
      chooseMode("split");
      await tick();
    }
    const view = editorView;
    if (!view) {
      return;
    }

    const head = view.state.selection.main.head;
    const line = view.state.doc.lineAt(head);
    const text = view.state.doc.toString();
    const offset = head - line.from;
    let result: TableResult;
    if (action === "create") {
      result = createTable(text, line.number, offset);
    } else if (action === "insertRow") {
      result = insertTableRow(text, line.number, offset);
    } else if (action === "addColumn") {
      result = addTableColumn(text, line.number, offset);
    } else if (action === "deleteRow") {
      result = deleteTableRow(text, line.number, offset);
    } else {
      result = alignTableColumn(text, line.number, offset);
    }

    if (tableFailed(result)) {
      showTableNotice(result.fail);
      view.focus();
      return;
    }

    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: result.text },
      selection: { anchor: result.cursor },
      scrollIntoView: true,
    });
    view.focus();
  }

  /** File shortcuts, Ctrl+W, find, replace, and zoom. Capture so the editor and the WebView do not eat them. */
  $effect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey) {
        const key = event.key.toLowerCase();
        if (key === "n") {
          event.preventDefault();
          void newNote();
          return;
        }
        if (key === "o") {
          event.preventDefault();
          void openFile();
          return;
        }
        if (key === "s") {
          event.preventDefault();
          if (event.shiftKey) {
            void saveAsCurrent();
            return;
          }
          void saveCurrent();
          return;
        }
        if (key === "w") {
          event.preventDefault();
          void closeTabById(activeId);
          return;
        }
        if ((key === "f" || key === "h") && !event.altKey) {
          event.preventDefault();
          event.stopPropagation();
          void openNoteSearch(key === "h");
          return;
        }
      }
      const next = nextFontPercent(fontPercent, event);
      if (next === null) {
        return;
      }
      event.preventDefault();
      if (next === fontPercent) {
        return;
      }
      fontPercent = next;
      settings = { ...settings, fontPercent: next };
      persistSettings();
      editorView?.requestMeasure();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
    };
  });

  $effect(() => {
    if (!inApp()) {
      return;
    }
    let alive = true;
    let stopClose: (() => void) | undefined;
    const appWindow = getCurrentWindow();

    appWindow
      .onCloseRequested(async (event) => {
        if (closing) {
          return;
        }
        event.preventDefault();
        const allowed = await confirmCloseWindow();
        if (!allowed) {
          return;
        }
        closing = true;
        await appWindow.destroy();
      })
      .then((stop) => {
        if (!alive) {
          stop();
          return;
        }
        stopClose = stop;
      });

    return () => {
      alive = false;
      stopClose?.();
    };
  });

  $effect(() => {
    if (!inApp()) {
      return;
    }
    let alive = true;
    let stopDrop: (() => void) | undefined;

    getCurrentWindow()
      .onDragDropEvent((event) => {
        if (event.payload.type === "enter") {
          dropOver = dropHasNote(event.payload.paths);
          return;
        }
        if (event.payload.type === "over") {
          return;
        }
        dropOver = false;
        if (event.payload.type === "drop") {
          void enqueueDroppedNotes(event.payload.paths);
        }
      })
      .then((stop) => {
        if (!alive) {
          stop();
          return;
        }
        stopDrop = stop;
      });

    return () => {
      alive = false;
      dropOver = false;
      stopDrop?.();
    };
  });

  $effect(() => {
    document.documentElement.lang = lang;
    applyNativeLanguage(lang);
  });

  $effect(() => {
    if (!inApp()) {
      return;
    }
    const tab = activeTab;
    const title = tab ? windowTitle(noteName(tab.path), tab.dirty) : "Latebra";
    void getCurrentWindow().setTitle(title);
  });

  $effect(() => {
    setKatexCompletePickHandler(rememberKatexCommand);
    return () => {
      setKatexCompletePickHandler(null);
    };
  });

  $effect(() => {
    if (!inApp()) {
      return;
    }
    let alive = true;
    loadThemes()
      .then((file) => {
        if (!alive || themeTouched) {
          return;
        }
        customThemes = file.themes;
        activeTheme = resolvedActive(file);
      })
      .catch(() => {});
    loadPdf()
      .then((file) => {
        if (!alive || pdfTouched) {
          return;
        }
        pdfSettings = file;
      })
      .catch(() => {})
      .finally(() => {
        if (alive) {
          pdfReady = true;
        }
      });
    loadSettings()
      .then((file) => {
        if (!alive || settingsTouched) {
          return;
        }
        applyLoadedSettings(file);
        void pruneRecents();
      })
      .catch(() => {})
      .finally(() => {
        if (!alive) {
          return;
        }
        settingsReady = true;
        void drainDroppedNotes();
        void takeOpenedNotes();
      });
    return () => {
      alive = false;
    };
  });

  $effect(() => {
    if (!inApp()) {
      return;
    }
    let alive = true;
    let stopOpen: (() => void) | undefined;

    listen("opened-paths", () => {
      void takeOpenedNotes();
    }).then((stop) => {
      if (!alive) {
        stop();
        return;
      }
      stopOpen = stop;
    });

    return () => {
      alive = false;
      stopOpen?.();
    };
  });

  $effect(() => {
    if (!themeOpen && !fileOpen && !langOpen && !tableOpen) {
      return;
    }
    const close = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) {
        return;
      }
      if (themeOpen) {
        const panel = document.querySelector(".theme-panel");
        if (!panel?.contains(target)) {
          themeOpen = false;
        }
      }
      if (fileOpen) {
        const panel = document.querySelector(".file-panel");
        if (!panel?.contains(target)) {
          fileOpen = false;
        }
      }
      if (langOpen) {
        const panel = document.querySelector(".lang-panel");
        if (!panel?.contains(target)) {
          langOpen = false;
        }
      }
      if (tableOpen) {
        const panel = document.querySelector(".table-panel");
        if (!panel?.contains(target)) {
          tableOpen = false;
        }
      }
    };
    window.addEventListener("click", close);
    return () => {
      window.removeEventListener("click", close);
    };
  });

  /** Escape closes File, Theme, Language, and the PDF dialog. */
  $effect(() => {
    if (!themeOpen && !fileOpen && !langOpen && !tableOpen && !pdfOpen && !settingsOpen) {
      return;
    }
    const close = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }
      fileOpen = false;
      themeOpen = false;
      langOpen = false;
      tableOpen = false;
      if (pdfOpen) {
        cancelPdf();
      }
      if (settingsOpen) {
        closeSettings();
      }
    };
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("keydown", close);
    };
  });

  /** Rendered note. Empty until a document is open. */
  let previewHtml = $state("");

  /** Printed preview. Hidden on screen. The print stylesheet shows only this. */
  let printSheet: HTMLDivElement | undefined = $state();

  /** Rewrite the print @page rule for this export. Cancel never calls this. */
  function writePrintPage(css: string) {
    let node = document.getElementById("pdf-page");
    if (!(node instanceof HTMLStyleElement)) {
      node = document.createElement("style");
      node.id = "pdf-page";
      document.head.appendChild(node);
    }
    node.textContent = css;
  }

  /** Put body classes, variables, and margin boxes on the sheet before print. */
  function applyPrintBody(sheet: HTMLDivElement, file: PdfFile, docName: string) {
    const customFont = currentCustom?.font ?? null;
    const body = printBody(file, customFont);
    sheet.classList.toggle("numbered", body.numbered);
    sheet.classList.toggle("hide-checkboxes", body.hideCheckboxes);
    sheet.classList.toggle("hide-code", body.hideCode);
    sheet.style.setProperty("--pdf-heading", body.headingColor);
    sheet.style.setProperty("--pdf-font-pt", `${body.fontPt}pt`);
    sheet.style.setProperty("--pdf-font", body.fontFamily);
    const header = resolveHeader(file.headerSource, docName, firstHeading(sheet), file.headerText);
    const page = printPage(file, header, file.footerText, lang, customFont);
    writePrintPage(printPageCss(page));
  }

  /**
  Print the preview on paper, in light colors.
  The sheet is filled in this click so the dialog is not a debounce behind.
  */
  function exportPdf(file: PdfFile, docName: string) {
    const tab = activeTab;
    if (!tab) {
      return;
    }
    const html = renderPreview(tab.text, tab.path);
    previewHtml = html;
    const sheet = printSheet;
    if (sheet) {
      destroyCharts(sheet);
      sheet.innerHTML = html;
      applyPrintBody(sheet, file, docName);
      mountCharts(sheet, paperChartColors);
    }
    printNote().catch(() => {});
  }

  /** Open the PDF dialog from the saved options and the current note name. */
  function openPdfDialog() {
    if (!pdfReady || !activeTab) {
      return;
    }
    fileOpen = false;
    themeOpen = false;
    langOpen = false;
    tableOpen = false;
    settingsOpen = false;
    pdfDraft = { ...pdfSettings };
    pdfDocName = documentTitle(activeTab?.path ?? null, t(lang, "untitled"));
    pdfColorDraft = null;
    pdfMarginDraft = String(pdfSettings.marginMm);
    pdfFontDraft = String(pdfSettings.fontPt);
    pdfOpen = true;
  }

  /** Close the dialog and drop the draft. */
  function cancelPdf() {
    pdfOpen = false;
    pdfColorDraft = null;
  }

  /** Write the current settings file. */
  function persistSettings() {
    settingsTouched = true;
    saveSettings(settings).catch(() => {});
  }

  /** Put a loaded file on screen: margin, view, zoom, wrap, and recents. */
  function applyLoadedSettings(file: SettingsFile) {
    settings = file;
    marginXDraft = String(file.marginX);
    mode = file.mode;
    editorShare = clampEditorShare(file.editorShare, defaultSettings.editorShare);
    syncScroll = file.syncScroll;
    numberHeadings = file.numberHeadings;
    fontPercent = file.fontPercent;
    applyWrapEverywhere(file.lineWrap);
    applySpellcheckEverywhere(file.spellcheck, lang);
    applyKatexEverywhere(file.latexSuggest, file.latexRecentCommands);
  }

  /** Put the KaTeX menu mode on the live editor and on every saved tab. */
  function applyKatexEverywhere(mode: LatexSuggest, recents: string[]) {
    setKatexComplete(mode, recents);
    if (editorView) {
      applyKatexComplete(editorView, mode, recents);
    }
    tabs = tabs.map((tab) => {
      if (!tab.editorState) {
        return tab;
      }
      return { ...tab, editorState: applyKatexCompleteToState(tab.editorState, mode, recents) };
    });
  }

  /** Keep a command accepted from the KaTeX menu, newest first. */
  function rememberKatexCommand(command: string) {
    const latexRecentCommands = rememberLatexRecent(settings.latexRecentCommands, command);
    settings = { ...settings, latexRecentCommands };
    persistSettings();
    setKatexComplete(settings.latexSuggest, latexRecentCommands);
  }

  /** Switch the ten commands shown after a bare backslash. */
  function changeLatexSuggest(value: string) {
    if (value !== "common" && value !== "recent") {
      return;
    }
    settings = { ...settings, latexSuggest: value };
    settingsTouched = true;
    applyKatexEverywhere(value, settings.latexRecentCommands);
  }

  /** Turn spell check on or off, in the interface language, on the live editor and every saved tab. */
  function applySpellcheckEverywhere(on: boolean, next: Lang) {
    setSpellcheck(on, next);
    if (editorView) {
      applySpellcheck(editorView, on, next);
    }
    tabs = tabs.map((tab) => {
      if (!tab.editorState) {
        return tab;
      }
      return { ...tab, editorState: applySpellcheckToState(tab.editorState, on, next) };
    });
  }

  /** Turn wrap on or off in the live editor and in every saved tab. */
  function applyWrapEverywhere(on: boolean) {
    setLineWrap(on);
    if (editorView) {
      applyLineWrap(editorView, on);
    }
    tabs = tabs.map((tab) => {
      if (!tab.editorState) {
        return tab;
      }
      return { ...tab, editorState: applyLineWrapToState(tab.editorState, on) };
    });
  }

  /** Open Settings from the File menu. */
  function openSettings() {
    fileOpen = false;
    themeOpen = false;
    langOpen = false;
    tableOpen = false;
    pdfOpen = false;
    marginXDraft = String(settings.marginX);
    settingsOpen = true;
  }

  /** Flip one settings checkbox and apply it at once. */
  function toggleSetting(key: "autosave" | "lineWrap" | "wordCount" | "spellcheck", on: boolean) {
    settings = { ...settings, [key]: on };
    settingsTouched = true;
    if (key === "lineWrap") {
      applyWrapEverywhere(on);
    }
    if (key === "spellcheck") {
      applySpellcheckEverywhere(on, lang);
    }
  }

  /** Keep a typed side margin when it is inside 16–120 px. */
  function typeMarginX(value: string) {
    marginXDraft = value;
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < minMarginX || parsed > maxMarginX) {
      return;
    }
    settings = { ...settings, marginX: Math.round(parsed) };
    settingsTouched = true;
  }

  /** The slider stays inside the range, so every move is a valid margin. */
  function slideMarginX(value: string) {
    const next = clampMarginX(Number(value), settings.marginX);
    settings = { ...settings, marginX: next };
    settingsTouched = true;
    marginXDraft = String(next);
  }

  /** Close Settings and store the last valid margin. */
  function closeSettings() {
    const next = clampMarginX(Number(marginXDraft), settings.marginX);
    settings = { ...settings, marginX: next };
    marginXDraft = String(next);
    settingsOpen = false;
    persistSettings();
  }

  /** Keep a typed heading color when it is a real color. */
  function typePdfColor(value: string) {
    pdfColorDraft = value;
    const parsed = parseColor(value);
    if (!parsed) {
      return;
    }
    pdfDraft = { ...pdfDraft, headingColor: parsed };
  }

  /** Restore the last valid heading color when the field is left. */
  function leavePdfColor() {
    const parsed = pdfColorDraft === null ? pdfDraft.headingColor : parseColor(pdfColorDraft);
    pdfColorDraft = null;
    if (!parsed) {
      return;
    }
    pdfDraft = { ...pdfDraft, headingColor: parsed };
  }

  /** The picker always yields a color. */
  function pickPdfColor(value: string) {
    const parsed = parseColor(value);
    if (!parsed) {
      return;
    }
    pdfColorDraft = null;
    pdfDraft = { ...pdfDraft, headingColor: parsed };
  }

  /** Save the draft, close the dialog, and open the system print dialog. */
  function printPdf() {
    const headingColor = parseColor(pdfColorDraft ?? pdfDraft.headingColor) ?? pdfDraft.headingColor;
    const marginMm = clampMargin(Number(pdfMarginDraft), pdfDraft.marginMm);
    const fontPt = clampFontPt(Number(pdfFontDraft), pdfDraft.fontPt);
    const next: PdfFile = {
      ...pdfDraft,
      headingColor,
      marginMm,
      fontPt,
    };
    pdfSettings = next;
    pdfTouched = true;
    savePdf(next).catch(() => {});
    pdfOpen = false;
    pdfColorDraft = null;
    exportPdf(next, pdfDocName);
  }

  /** The preview pane is the scroller. The node inside holds the rendered blocks. */
  let previewPane: HTMLElement | undefined = $state();
  let previewNode: HTMLElement | undefined = $state();

  /** Source line at the top of the editor. Line blocks sit under the content padding. */
  function editorTopLine(view: EditorView): number {
    const paddingTop = view.documentPadding.top;
    let height = view.scrollDOM.scrollTop - paddingTop;
    if (height < 0) {
      height = 0;
    }
    const block = view.lineBlockAtHeight(height);
    return view.state.doc.lineAt(block.from).number;
  }

  /** Move the preview to the editor's top line. No-op unless Split sync is on. */
  function alignPreview(rendered: string) {
    if (!syncScroll || mode !== "split") {
      return;
    }
    const view = editorView;
    const pane = previewPane;
    const preview = previewNode;
    if (!view || !pane || !preview) {
      return;
    }
    if (rendered.trim() === "") {
      pane.scrollTop = 0;
      return;
    }
    const line = editorTopLine(view);
    const blocks = measurePreviewBlocks(preview, pane);
    const maxScroll = pane.scrollHeight - pane.clientHeight;
    pane.scrollTop = scrollTopForLine(line, blocks, maxScroll);
  }

  $effect(() => {
    if (!syncScroll || mode !== "split") {
      return;
    }
    alignPreview(previewHtml);
  });

  /**
  Font scale and heading numbers change block heights without a new render.
  Measure the editor, then realign on the next frame, once those heights exist.
  */
  $effect(() => {
    if (!syncScroll || mode !== "split") {
      return;
    }
    const scale = fontPercent;
    const numbered = numberHeadings;
    const view = editorView;
    if (!view) {
      return;
    }
    view.requestMeasure();
    const frame = requestAnimationFrame(() => {
      if (fontPercent !== scale || numberHeadings !== numbered) {
        return;
      }
      alignPreview(previewHtml);
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  });

  $effect(() => {
    const source = activeTab?.text ?? "";
    const handle = setTimeout(() => {
      previewHtml = renderPreview(source, activeTab?.path ?? null);
    }, 150);
    return () => {
      clearTimeout(handle);
    };
  });

  /** Write dirty tabs that already have a path, a second after the last edit. */
  $effect(() => {
    if (!settings.autosave) {
      return;
    }
    const pending = tabs.some((tab) => tab.dirty && tab.path);
    if (!pending) {
      return;
    }
    const handle = setTimeout(() => {
      void autosaveDirty();
    }, 1000);
    return () => {
      clearTimeout(handle);
    };
  });

  /** Save every dirty tab that has a path. A failed write leaves that tab dirty. */
  async function autosaveDirty() {
    const snapshot = tabs.filter((tab) => tab.dirty && tab.path);
    for (const tab of snapshot) {
      const path = tab.path;
      if (!path) {
        continue;
      }
      try {
        await writeNoteQuiet(path, tab.text);
      } catch {
        continue;
      }
      markSaved(tab.id, tab.text, path);
    }
  }

  /** Draw chart fences after the preview HTML is in the pane. Theme changes recolor them. */
  $effect(() => {
    previewHtml;
    activeTheme;
    currentCustom;
    const node = previewNode;
    if (!node) {
      return;
    }
    destroyCharts(node);
    let cancelled = false;
    void tick().then(() => {
      if (cancelled || previewNode !== node) {
        return;
      }
      mountCharts(node);
    });
    return () => {
      cancelled = true;
      destroyCharts(node);
    };
  });

  /** Flip the Markdown task for a preview checkbox. The preview redraws at once. */
  function togglePreviewTask(event: MouseEvent): boolean {
    const target = event.target;
    if (!(target instanceof Element)) {
      return false;
    }
    const box = target.closest(".task-list-item-checkbox");
    if (!box) {
      return false;
    }
    event.preventDefault();

    const item = box.closest("li");
    const lineText = item?.getAttribute("data-line") ?? "";
    const line = Number(lineText);
    if (!Number.isInteger(line) || line < 1) {
      return true;
    }

    const view = editorView;
    if (!view) {
      return true;
    }
    const next = toggleTaskLine(view.state.doc.toString(), line);
    if (next === null) {
      return true;
    }

    const lineAt = view.state.doc.line(line);
    const insert = next.split("\n")[line - 1] ?? lineAt.text;
    view.dispatch({
      changes: { from: lineAt.from, to: lineAt.to, insert },
    });
    previewHtml = renderPreview(view.state.doc.toString(), activeTab?.path ?? null);
    return true;
  }

  /** Open http(s) links outside the window. Anything else stays in the preview. */
  function openPreviewLink(event: MouseEvent) {
    if (event.type === "click" && togglePreviewTask(event)) {
      return;
    }
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    const link = target.closest("a");
    if (link) {
      event.preventDefault();

      const href = link.getAttribute("href") ?? "";
      const isWebLink = href.startsWith("http://") || href.startsWith("https://");
      if (!isWebLink) {
        return;
      }

      openUrl(href).catch(() => {
        window.open(href, "_blank", "noopener");
      });
      return;
    }
    if (event.type === "click") {
      void jumpPreviewHeading(event);
    }
  }

  /** Put the cursor on the source line of a preview heading. Preview first switches to split. */
  async function jumpPreviewHeading(event: MouseEvent) {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    const heading = target.closest("h1, h2, h3, h4, h5, h6");
    if (!heading) {
      return;
    }
    const lineText = heading.getAttribute("data-line") ?? "";
    const line = Number(lineText);
    if (!Number.isInteger(line) || line < 1) {
      return;
    }
    if (mode === "preview") {
      chooseMode("split");
      await tick();
    }
    const view = editorView;
    if (!view || line > view.state.doc.lines) {
      return;
    }
    const lineAt = view.state.doc.line(line);
    view.dispatch({
      selection: { anchor: lineAt.from },
      effects: EditorView.scrollIntoView(lineAt.from, { y: "center" }),
    });
    view.focus();
  }

  /** Catch task and link clicks inside the rendered note, including Enter on a focused link. */
  function previewLinks(node: HTMLElement) {
    node.addEventListener("click", openPreviewLink);
    node.addEventListener("auxclick", openPreviewLink);
    return {
      destroy() {
        node.removeEventListener("click", openPreviewLink);
        node.removeEventListener("auxclick", openPreviewLink);
      },
    };
  }
</script>

<svelte:head>
  <title>Latebra</title>
</svelte:head>

<div
  class="app"
  data-theme={themeKind(activeTheme)}
  style={customStyle(currentCustom)}
  style:--text-scale={fontPercent / 100}
  style:--view-margin-x="{settings.marginX}px"
>
  <header class="toolbar">
    <div class="toolbar-scroll">
    <div class="toolbar-group">
      <button
        type="button"
        aria-expanded={fileOpen}
        aria-haspopup="true"
        onclick={(event) => {
          event.stopPropagation();
          themeOpen = false;
          langOpen = false;
          tableOpen = false;
          fileOpen = !fileOpen;
          if (fileOpen) {
            void pruneRecents();
          }
        }}
      >
        {t(lang, "file")}
      </button>
    </div>
    <div class="toolbar-group toolbar-modes">
      <button
        type="button"
        aria-pressed={mode === "editor"}
        onclick={() => chooseMode("editor")}
      >
        {t(lang, "editor")}
      </button>
      <button
        type="button"
        aria-pressed={mode === "preview"}
        onclick={() => chooseMode("preview")}
      >
        {t(lang, "preview")}
      </button>
      <button
        type="button"
        aria-pressed={mode === "split"}
        onclick={() => chooseMode("split")}
      >
        {t(lang, "split")}
      </button>
    </div>
    <div class="toolbar-group">
      <button type="button" aria-pressed={syncScroll} onclick={toggleSyncScroll}>
        {t(lang, "syncScroll")}
      </button>
      <button type="button" aria-pressed={numberHeadings} onclick={toggleNumberHeadings}>
        {t(lang, "numberHeadings")}
      </button>
      <button
        type="button"
        aria-expanded={langOpen}
        aria-haspopup="true"
        onclick={(event) => {
          event.stopPropagation();
          fileOpen = false;
          themeOpen = false;
          tableOpen = false;
          langOpen = !langOpen;
        }}
      >
        {languageChoices.find((choice) => choice.id === lang)?.label}
      </button>
      <button
        type="button"
        aria-expanded={themeOpen}
        onclick={(event) => {
          event.stopPropagation();
          fileOpen = false;
          langOpen = false;
          tableOpen = false;
          themeOpen = !themeOpen;
        }}
      >
        {themeLabel(activeTheme)}
      </button>
    </div>
    </div>
    {#if fileOpen}
      <div class="file-panel" aria-label={t(lang, "file")}>
        <button
          type="button"
          title="Ctrl+N"
          onclick={() => {
            fileOpen = false;
            void newNote();
          }}
        >
          <IconFilePlus />
          {t(lang, "new")}
        </button>
        <button
          type="button"
          title="Ctrl+O"
          onclick={() => {
            fileOpen = false;
            void openFile();
          }}
        >
          <IconFolderOpen />
          {t(lang, "open")}
        </button>
        <span class="file-save-wrap" title="Ctrl+S">
          <button
            type="button"
            title="Ctrl+S"
            disabled={!hasNote}
            onclick={() => {
              fileOpen = false;
              void saveCurrent();
            }}
          >
            <IconDeviceFloppy />
            {t(lang, "save")}
          </button>
        </span>
        <button
          type="button"
          title="Ctrl+Shift+S"
          disabled={!hasNote}
          onclick={() => {
            fileOpen = false;
            void saveAsCurrent();
          }}
        >
          <IconFileExport />
          {t(lang, "saveAs")}
        </button>
        <button
          type="button"
          disabled={!hasNote}
          onclick={() => {
            fileOpen = false;
            copyMarkdown();
          }}
        >
          <IconCopy />
          {copied ? t(lang, "copied") : t(lang, "copy")}
        </button>
        <button
          type="button"
          disabled={!pdfReady || !hasNote}
          onclick={() => {
            openPdfDialog();
          }}
        >
          <IconFileTypePdf />
          {t(lang, "exportPdf")}
        </button>
        <button
          type="button"
          onclick={() => {
            fileOpen = false;
            void openExample();
          }}
        >
          <IconFileDescription />
          {t(lang, "openExample")}
        </button>
        <button
          type="button"
          onclick={() => {
            fileOpen = false;
            void openKatexGuideNote();
          }}
        >
          <IconFileDescription />
          {t(lang, "openKatexGuide")}
        </button>
        <button type="button" onclick={openSettings}>
          <IconSettings />
          {t(lang, "settings")}
        </button>
        {#if settings.recentPaths.length > 0}
          <p class="file-recents-label">{t(lang, "recents")}</p>
          {#each settings.recentPaths as path (path)}
            <button
              type="button"
              onclick={() => {
                fileOpen = false;
                void openRecent(path);
              }}
            >
              {noteName(path)}
            </button>
          {/each}
        {/if}
      </div>
    {/if}
    {#if langOpen}
      <div class="lang-panel" aria-label={t(lang, "language")}>
        {#each languageChoices as choice (choice.id)}
          <button
            type="button"
            aria-pressed={lang === choice.id}
            onclick={() => chooseLanguage(choice.id)}
          >
            {choice.label}
          </button>
        {/each}
      </div>
    {/if}
    {#if themeOpen}
      <div class="theme-panel" aria-label={t(lang, "theme")}>
        <div class="theme-list">
          {#each themeNames as name (name)}
            <button
              type="button"
              aria-pressed={activeTheme === name}
              onclick={() => chooseTheme(name)}
            >
              {themeLabel(name)}
            </button>
          {/each}
        </div>
        <div class="theme-actions">
          <button type="button" onclick={createTheme}>{t(lang, "new")}</button>
          {#if currentCustom}
            <button type="button" onclick={() => deleteTheme(currentCustom.name)}>{t(lang, "delete")}</button>
          {/if}
        </div>
        {#if currentCustom}
          <label class="theme-field">
            {t(lang, "name")}
            <input
              type="text"
              value={nameDraft ?? currentCustom.name}
              oninput={(event) => (nameDraft = event.currentTarget.value)}
              onblur={() => currentCustom && leaveName(currentCustom.name)}
            />
          </label>
          {#each colorFields as field (field.key)}
            <label class="theme-color">
              <span>{colorLabel(field.key)}</span>
              <input
                type="color"
                value={currentCustom[field.key].toLowerCase()}
                oninput={(event) =>
                  currentCustom && pickColor(currentCustom.name, field.key, event.currentTarget.value)}
              />
              <input
                type="text"
                spellcheck="false"
                value={colorText(currentCustom, field.key)}
                oninput={(event) =>
                  currentCustom && typeColor(currentCustom.name, field.key, event.currentTarget.value)}
                onblur={() => currentCustom && leaveColor(currentCustom.name, field.key)}
              />
            </label>
          {/each}
          <label class="theme-field">
            {t(lang, "font")}
            <input
              type="text"
              spellcheck="false"
              value={fontDraft ?? currentCustom.font}
              oninput={(event) => currentCustom && typeFont(currentCustom.name, event.currentTarget.value)}
              onblur={() => currentCustom && leaveFont(currentCustom.name)}
            />
          </label>
        {/if}
      </div>
    {/if}
  </header>

  {#if hasNote}
    <div class="tab-bar">
      <div class="tab-list" role="tablist" aria-label={t(lang, "openTabs")}>
        {#each tabs as tab (tab.id)}
          <div class="tab" class:active={tab.id === activeId} role="presentation">
            <button
              type="button"
              class="tab-name"
              role="tab"
              aria-selected={tab.id === activeId}
              onclick={() => activateTab(tab.id)}
            >
              {#if tab.dirty}*{/if}{noteName(tab.path)}
            </button>
            <button
              type="button"
              class="tab-close"
              aria-label={t(lang, "closeTab")}
              onclick={() => void closeTabById(tab.id)}
            >
              ×
            </button>
          </div>
        {/each}
      </div>
      <button
        type="button"
        class="tab-add"
        aria-label={t(lang, "newTab")}
        onclick={() => void newNote()}
      >
        +
      </button>
    </div>

    <main class="workspace">
      <section
        class="pane editor-pane"
        class:is-hidden={mode === "preview"}
        class:is-split={mode === "split"}
        style:flex-basis={mode === "split" ? `${editorShare * 100}%` : undefined}
        aria-label={t(lang, "editor")}
      >
        {#if mode !== "preview"}
          <div class="editor-tools">
            <button
              type="button"
              aria-label={t(lang, "table")}
              title={t(lang, "table")}
              aria-expanded={tableOpen}
              aria-haspopup="true"
              onclick={(event) => {
                event.stopPropagation();
                fileOpen = false;
                themeOpen = false;
                langOpen = false;
                tableOpen = !tableOpen;
              }}
            >
              <IconTable />
            </button>
            {#if tableOpen}
              <div class="table-panel" aria-label={t(lang, "table")}>
                <button type="button" onclick={() => void runTableAction("create")}>
                  {t(lang, "createTable")}
                </button>
                <button type="button" onclick={() => void runTableAction("insertRow")}>
                  {t(lang, "insertTableRow")}
                </button>
                <button type="button" onclick={() => void runTableAction("addColumn")}>
                  {t(lang, "addTableColumn")}
                </button>
                <button type="button" onclick={() => void runTableAction("deleteRow")}>
                  {t(lang, "deleteTableRow")}
                </button>
                <button type="button" onclick={() => void runTableAction("align")}>
                  {t(lang, "alignTableColumn")}
                </button>
              </div>
            {/if}
          </div>
        {/if}
        <div class="editor-host" bind:this={editorHost}></div>
      </section>
      {#if mode === "split"}
        <div
          class="split-bar"
          role="slider"
          aria-label={t(lang, "editorWidth")}
          aria-orientation="horizontal"
          aria-valuemin={20}
          aria-valuemax={80}
          aria-valuenow={Math.round(editorShare * 100)}
          tabindex="0"
          onpointerdown={dragSplit}
          onkeydown={keySplit}
        ></div>
      {/if}
      {#if mode !== "editor"}
        <section class="pane preview-pane" aria-label={t(lang, "preview")} bind:this={previewPane}>
          <div class="preview" class:numbered={numberHeadings} use:previewLinks bind:this={previewNode}>
            {@html previewHtml}
          </div>
        </section>
      {/if}
    </main>
  {:else}
    <main class="welcome">
      <div class="welcome-actions">
        <button type="button" onclick={() => void openFile()}>{t(lang, "openFile")}</button>
        <button type="button" onclick={() => void newNote()}>{t(lang, "createFile")}</button>
        <button type="button" onclick={() => void openExample()}>{t(lang, "openExample")}</button>
      </div>
      {#if settings.recentPaths.length > 0}
        <div class="welcome-recents">
          <p>{t(lang, "recents")}</p>
          {#each settings.recentPaths as path (path)}
            <button type="button" onclick={() => void openRecent(path)}>{noteName(path)}</button>
          {/each}
        </div>
      {/if}
    </main>
  {/if}

  <footer class="status">
    <span class="status-note">
      {#if activeTab}
        {noteName(activeTab.path)} · {activeTab.dirty ? t(lang, "unsaved") : t(lang, "saved")} · UTF-8
        {#if settings.wordCount}
          · {countWords(activeTab.text)} {t(lang, "words")}
        {/if}
      {:else}
        Latebra
      {/if}
    </span>
    <span class="status-version">{version}</span>
  </footer>

  {#if pdfOpen}
    <div
      class="pdf-overlay"
      role="presentation"
      onclick={(event) => {
        if (event.target === event.currentTarget) {
          cancelPdf();
        }
      }}
      onkeydown={(event) => {
        if (event.key === "Escape") {
          cancelPdf();
        }
      }}
    >
      <div class="pdf-dialog" role="dialog" aria-modal="true" aria-label={t(lang, "exportPdf")}>
        <h2>{t(lang, "exportPdf")}</h2>

        <label class="pdf-color">
          <span>{t(lang, "headingColor")}</span>
          <input
            type="color"
            value={pdfDraft.headingColor.toLowerCase()}
            oninput={(event) => pickPdfColor(event.currentTarget.value)}
          />
          <input
            type="text"
            spellcheck="false"
            value={pdfColorDraft ?? pdfDraft.headingColor}
            oninput={(event) => typePdfColor(event.currentTarget.value)}
            onblur={leavePdfColor}
          />
        </label>

        <label class="pdf-check">
          <input
            type="checkbox"
            checked={pdfDraft.numberHeadings}
            onchange={(event) => {
              pdfDraft = { ...pdfDraft, numberHeadings: event.currentTarget.checked };
            }}
          />
          <span>{t(lang, "numberHeadings")}</span>
        </label>

        <label class="pdf-field">
          <span>{t(lang, "header")}</span>
          <select
            value={pdfDraft.headerSource}
            onchange={(event) => {
              pdfDraft = { ...pdfDraft, headerSource: event.currentTarget.value as HeaderSource };
            }}
          >
            <option value="none">{t(lang, "headerNone")}</option>
            <option value="name">{t(lang, "headerName")}</option>
            <option value="heading">{t(lang, "headerHeading")}</option>
            <option value="custom">{t(lang, "headerCustom")}</option>
          </select>
        </label>

        <label class="pdf-field">
          <span>{t(lang, "documentName")}</span>
          <input
            type="text"
            value={pdfDocName}
            oninput={(event) => (pdfDocName = event.currentTarget.value)}
          />
        </label>

        <label class="pdf-field">
          <span>{t(lang, "headerText")}</span>
          <input
            type="text"
            value={pdfDraft.headerText}
            oninput={(event) => {
              pdfDraft = { ...pdfDraft, headerText: event.currentTarget.value };
            }}
          />
        </label>

        <label class="pdf-field">
          <span>{t(lang, "footer")}</span>
          <input
            type="text"
            value={pdfDraft.footerText}
            oninput={(event) => {
              pdfDraft = { ...pdfDraft, footerText: event.currentTarget.value };
            }}
          />
        </label>

        <label class="pdf-check">
          <input
            type="checkbox"
            checked={pdfDraft.pageNumber}
            onchange={(event) => {
              pdfDraft = { ...pdfDraft, pageNumber: event.currentTarget.checked };
            }}
          />
          <span>{t(lang, "pageNumber")}</span>
        </label>

        <label class="pdf-field">
          <span>{t(lang, "pageNumberPlace")}</span>
          <select
            value={pdfDraft.pageNumberPlace}
            onchange={(event) => {
              pdfDraft = {
                ...pdfDraft,
                pageNumberPlace: event.currentTarget.value as PageNumberPlace,
              };
            }}
          >
            <option value="top-left">{t(lang, "placeTopLeft")}</option>
            <option value="top-center">{t(lang, "placeTopCenter")}</option>
            <option value="top-right">{t(lang, "placeTopRight")}</option>
            <option value="bottom-left">{t(lang, "placeBottomLeft")}</option>
            <option value="bottom-center">{t(lang, "placeBottomCenter")}</option>
            <option value="bottom-right">{t(lang, "placeBottomRight")}</option>
          </select>
        </label>

        <label class="pdf-field">
          <span>{t(lang, "pageNumberFormat")}</span>
          <select
            value={pdfDraft.pageNumberFormat}
            onchange={(event) => {
              pdfDraft = {
                ...pdfDraft,
                pageNumberFormat: event.currentTarget.value as PageNumberFormat,
              };
            }}
          >
            <option value="plain">{t(lang, "formatPlain")}</option>
            <option value="total">{t(lang, "formatTotal")}</option>
            <option value="word">{t(lang, "formatWord")}</option>
          </select>
        </label>

        <label class="pdf-check">
          <input
            type="checkbox"
            checked={pdfDraft.hideHeaderFooterFirst}
            onchange={(event) => {
              pdfDraft = { ...pdfDraft, hideHeaderFooterFirst: event.currentTarget.checked };
            }}
          />
          <span>{t(lang, "hideHeaderFooterFirst")}</span>
        </label>

        <label class="pdf-check">
          <input
            type="checkbox"
            checked={pdfDraft.pageNumberFirst}
            onchange={(event) => {
              pdfDraft = { ...pdfDraft, pageNumberFirst: event.currentTarget.checked };
            }}
          />
          <span>{t(lang, "pageNumberFirst")}</span>
        </label>

        <label class="pdf-field">
          <span>{t(lang, "marginMm")}</span>
          <input
            type="number"
            min="10"
            max="30"
            step="1"
            value={pdfMarginDraft}
            oninput={(event) => (pdfMarginDraft = event.currentTarget.value)}
          />
        </label>

        <label class="pdf-field">
          <span>{t(lang, "fontPt")}</span>
          <input
            type="number"
            min="9"
            max="16"
            step="1"
            value={pdfFontDraft}
            oninput={(event) => (pdfFontDraft = event.currentTarget.value)}
          />
        </label>

        <label class="pdf-check">
          <input
            type="checkbox"
            checked={pdfDraft.hideCheckboxes}
            onchange={(event) => {
              pdfDraft = { ...pdfDraft, hideCheckboxes: event.currentTarget.checked };
            }}
          />
          <span>{t(lang, "hideCheckboxes")}</span>
        </label>

        <label class="pdf-check">
          <input
            type="checkbox"
            checked={pdfDraft.hideCodeBlocks}
            onchange={(event) => {
              pdfDraft = { ...pdfDraft, hideCodeBlocks: event.currentTarget.checked };
            }}
          />
          <span>{t(lang, "hideCodeBlocks")}</span>
        </label>

        <label class="pdf-field">
          <span>{t(lang, "watermark")}</span>
          <select
            value={pdfDraft.watermark}
            onchange={(event) => {
              pdfDraft = { ...pdfDraft, watermark: event.currentTarget.value as Watermark };
            }}
          >
            <option value="normal">{t(lang, "watermarkNormal")}</option>
            <option value="faint">{t(lang, "watermarkFaint")}</option>
            <option value="hidden">{t(lang, "watermarkHidden")}</option>
          </select>
        </label>

        <p class="pdf-notice">{t(lang, "printNotice")}</p>

        <div class="pdf-actions">
          <button type="button" onclick={cancelPdf}>{t(lang, "cancel")}</button>
          <button type="button" onclick={printPdf}>{t(lang, "print")}</button>
        </div>
      </div>
    </div>
  {/if}

  {#if settingsOpen}
    <div
      class="settings-overlay"
      role="presentation"
      onclick={(event) => {
        if (event.target === event.currentTarget) {
          closeSettings();
        }
      }}
      onkeydown={(event) => {
        if (event.key === "Escape") {
          closeSettings();
        }
      }}
    >
      <div class="settings-dialog" role="dialog" aria-modal="true" aria-label={t(lang, "settings")}>
        <h2>{t(lang, "settings")}</h2>
        <label class="settings-field">
          <span>{t(lang, "marginX")}</span>
          <input
            type="number"
            min={minMarginX}
            max={maxMarginX}
            value={marginXDraft}
            oninput={(event) => typeMarginX(event.currentTarget.value)}
          />
        </label>
        <input
          type="range"
          min={minMarginX}
          max={maxMarginX}
          value={settings.marginX}
          aria-label={t(lang, "marginX")}
          oninput={(event) => slideMarginX(event.currentTarget.value)}
        />
        <label class="settings-check">
          <input
            type="checkbox"
            checked={settings.autosave}
            onchange={(event) => toggleSetting("autosave", event.currentTarget.checked)}
          />
          <span>{t(lang, "autosave")}</span>
        </label>
        <label class="settings-check">
          <input
            type="checkbox"
            checked={settings.lineWrap}
            onchange={(event) => toggleSetting("lineWrap", event.currentTarget.checked)}
          />
          <span>{t(lang, "lineWrap")}</span>
        </label>
        <label class="settings-check">
          <input
            type="checkbox"
            checked={settings.wordCount}
            onchange={(event) => toggleSetting("wordCount", event.currentTarget.checked)}
          />
          <span>{t(lang, "wordCount")}</span>
        </label>
        <label class="settings-check">
          <input
            type="checkbox"
            checked={settings.spellcheck}
            onchange={(event) => toggleSetting("spellcheck", event.currentTarget.checked)}
          />
          <span>{t(lang, "spellcheck")}</span>
        </label>
        <label class="settings-stack">
          <span>{t(lang, "latexSuggest")}</span>
          <select
            value={settings.latexSuggest}
            onchange={(event) => changeLatexSuggest(event.currentTarget.value)}
          >
            <option value="common">{t(lang, "latexSuggestCommon")}</option>
            <option value="recent">{t(lang, "latexSuggestRecent")}</option>
          </select>
        </label>
        <div class="settings-actions">
          <button type="button" onclick={closeSettings}>{t(lang, "close")}</button>
        </div>
      </div>
    </div>
  {/if}
  {#if dropOver}
    <div class="drop-overlay" aria-live="polite">{t(lang, "dropToOpen")}</div>
  {/if}
  {#if tableNotice}
    <div class="table-notice" role="status">{tableNotice}</div>
  {/if}
</div>

<div class="print-sheet preview" bind:this={printSheet}></div>
