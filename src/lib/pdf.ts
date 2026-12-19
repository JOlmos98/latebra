import { invoke } from "@tauri-apps/api/core";
import { inApp } from "$lib/files";
import type { Lang } from "$lib/i18n";
import { fontFamily, parseColor } from "$lib/theme";

export type HeaderSource = "none" | "name" | "heading" | "custom";

export type PageNumberPlace =
  | "top-left"
  | "top-center"
  | "top-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

export type PageNumberFormat = "plain" | "total" | "word";

export type Watermark = "normal" | "faint" | "hidden";

export type PdfFile = {
  headingColor: string;
  numberHeadings: boolean;
  headerSource: HeaderSource;
  headerText: string;
  footerText: string;
  pageNumber: boolean;
  pageNumberPlace: PageNumberPlace;
  pageNumberFormat: PageNumberFormat;
  hideHeaderFooterFirst: boolean;
  pageNumberFirst: boolean;
  marginMm: number;
  fontPt: number;
  hideCheckboxes: boolean;
  hideCodeBlocks: boolean;
  watermark: Watermark;
};

export const defaultPdf: PdfFile = {
  headingColor: "#1C1C1C",
  numberHeadings: false,
  headerSource: "none",
  headerText: "",
  footerText: "",
  pageNumber: false,
  pageNumberPlace: "bottom-center",
  pageNumberFormat: "plain",
  hideHeaderFooterFirst: false,
  pageNumberFirst: true,
  marginMm: 20,
  fontPt: 12,
  hideCheckboxes: false,
  hideCodeBlocks: false,
  watermark: "normal",
};

const headerSources: HeaderSource[] = ["none", "name", "heading", "custom"];
const pageNumberPlaces: PageNumberPlace[] = [
  "top-left",
  "top-center",
  "top-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
];
const pageNumberFormats: PageNumberFormat[] = ["plain", "total", "word"];
const watermarks: Watermark[] = ["normal", "faint", "hidden"];

/** Keep a margin inside 10–30 mm. Anything else stays at the last valid value. */
export function clampMargin(value: number, lastValid: number): number {
  if (!Number.isFinite(value) || value < 10 || value > 30) {
    return lastValid;
  }
  return Math.round(value);
}

/** Keep a PDF body size inside 9–16 pt. Anything else stays at the last valid value. */
export function clampFontPt(value: number, lastValid: number): number {
  if (!Number.isFinite(value) || value < 9 || value > 16) {
    return lastValid;
  }
  return Math.round(value);
}

/** File name without .md, or the untitled label when the note has no path. */
export function documentTitle(path: string | null, untitled: string): string {
  if (!path) {
    return untitled;
  }
  const parts = path.split(/[/\\]/);
  const name = parts[parts.length - 1] ?? "";
  if (!name) {
    return untitled;
  }
  if (name.toLowerCase().endsWith(".md")) {
    return name.slice(0, -3);
  }
  return name;
}

function isHeaderSource(value: string): value is HeaderSource {
  return headerSources.includes(value as HeaderSource);
}

function isPageNumberPlace(value: string): value is PageNumberPlace {
  return pageNumberPlaces.includes(value as PageNumberPlace);
}

function isPageNumberFormat(value: string): value is PageNumberFormat {
  return pageNumberFormats.includes(value as PageNumberFormat);
}

function isWatermark(value: string): value is Watermark {
  return watermarks.includes(value as Watermark);
}

/** Fill missing or broken fields from the defaults. */
export function normalizePdf(raw: Partial<PdfFile> | null | undefined): PdfFile {
  const source = raw ?? {};
  const headingColor = parseColor(source.headingColor ?? "") ?? defaultPdf.headingColor;
  const headerSource = isHeaderSource(source.headerSource ?? "")
    ? source.headerSource
    : defaultPdf.headerSource;
  const pageNumberPlace = isPageNumberPlace(source.pageNumberPlace ?? "")
    ? source.pageNumberPlace
    : defaultPdf.pageNumberPlace;
  const pageNumberFormat = isPageNumberFormat(source.pageNumberFormat ?? "")
    ? source.pageNumberFormat
    : defaultPdf.pageNumberFormat;
  const watermark = isWatermark(source.watermark ?? "") ? source.watermark : defaultPdf.watermark;

  return {
    headingColor,
    numberHeadings: Boolean(source.numberHeadings),
    headerSource: headerSource ?? defaultPdf.headerSource,
    headerText: typeof source.headerText === "string" ? source.headerText : "",
    footerText: typeof source.footerText === "string" ? source.footerText : "",
    pageNumber: Boolean(source.pageNumber),
    pageNumberPlace: pageNumberPlace ?? defaultPdf.pageNumberPlace,
    pageNumberFormat: pageNumberFormat ?? defaultPdf.pageNumberFormat,
    hideHeaderFooterFirst: Boolean(source.hideHeaderFooterFirst),
    pageNumberFirst:
      source.pageNumberFirst === undefined ? defaultPdf.pageNumberFirst : Boolean(source.pageNumberFirst),
    marginMm: clampMargin(Number(source.marginMm), defaultPdf.marginMm),
    fontPt: clampFontPt(Number(source.fontPt), defaultPdf.fontPt),
    hideCheckboxes: Boolean(source.hideCheckboxes),
    hideCodeBlocks: Boolean(source.hideCodeBlocks),
    watermark: watermark ?? defaultPdf.watermark,
  };
}

/** Open the system print dialog. Outside the app, off Windows, or if the native command fails, this is window.print(). */
export function printNote(): Promise<void> {
  if (!inApp() || !navigator.userAgent.includes("Windows")) {
    window.print();
    return Promise.resolve();
  }
  return invoke<void>("print_note").catch(() => {
    window.print();
  });
}

/** Saved PDF options. Outside the app this is the default file. */
export function loadPdf(): Promise<PdfFile> {
  if (!inApp()) {
    return Promise.resolve({ ...defaultPdf });
  }
  return invoke<PdfFile>("load_pdf").then((file) => normalizePdf(file));
}

/** Write the whole file. The document name is not part of it. */
export function savePdf(file: PdfFile): Promise<void> {
  if (!inApp()) {
    return Promise.resolve();
  }
  return invoke("save_pdf", { pdf: file });
}

/** Body options the print sheet needs. Header, footer, and page numbers stay out. */
export type PrintBody = {
  numbered: boolean;
  hideCheckboxes: boolean;
  hideCode: boolean;
  headingColor: string;
  fontPt: number;
  marginMm: number;
  fontFamily: string;
};

/** Map saved PDF options and the active theme font onto the print sheet. */
export function printBody(file: PdfFile, customFont: string | null): PrintBody {
  return {
    numbered: file.numberHeadings,
    hideCheckboxes: file.hideCheckboxes,
    hideCode: file.hideCodeBlocks,
    headingColor: file.headingColor,
    fontPt: file.fontPt,
    marginMm: file.marginMm,
    fontFamily: fontFamily(customFont ?? ""),
  };
}

/** Extra vertical margin so header, footer, or the page number fit. */
const extraMarginMm = 8;

const marginBoxes: PageNumberPlace[] = [
  "top-left",
  "top-center",
  "top-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
];

/** Resolved header, footer, and page-number options for one export. */
export type PrintPage = {
  marginMm: number;
  fontPt: number;
  fontFamily: string;
  header: string;
  footer: string;
  pageNumber: boolean;
  pageNumberPlace: PageNumberPlace;
  pageNumberFormat: PageNumberFormat;
  hideHeaderFooterFirst: boolean;
  pageNumberFirst: boolean;
  watermark: Watermark;
  lang: Lang;
};

/** First h1–h6 text on the print sheet. Empty when the note has no heading. */
export function firstHeading(root: ParentNode): string {
  const heading = root.querySelector("h1, h2, h3, h4, h5, h6");
  return heading?.textContent?.trim() ?? "";
}

/** Header text for this export. The first-heading source uses the rendered sheet. */
export function resolveHeader(
  source: HeaderSource,
  docName: string,
  heading: string,
  custom: string,
): string {
  if (source === "name") {
    return docName.trim();
  }
  if (source === "heading") {
    return heading.trim();
  }
  if (source === "custom") {
    return custom.trim();
  }
  return "";
}

/** Escape a string so it can sit inside a CSS content value. */
export function escapeCssContent(value: string): string {
  let escaped = "";
  for (const char of value) {
    if (char === "\\") {
      escaped += "\\\\";
      continue;
    }
    if (char === '"') {
      escaped += '\\"';
      continue;
    }
    if (char === "\n") {
      escaped += "\\A ";
      continue;
    }
    if (char.charCodeAt(0) < 32) {
      continue;
    }
    escaped += char;
  }
  return escaped;
}

/** CSS content for the chosen page-number format. */
export function pageNumberCss(format: PageNumberFormat, lang: Lang): string {
  if (format === "total") {
    return 'counter(page) " / " counter(pages)';
  }
  if (format === "word") {
    const word = lang === "es" ? "Página" : "Page";
    return `"${word} " counter(page)`;
  }
  return "counter(page)";
}

/**
Move a centered page number to the right when the header or footer already
owns that center slot.
*/
export function resolvedPagePlace(
  place: PageNumberPlace,
  header: string,
  footer: string,
): PageNumberPlace {
  if (place === "top-center" && header) {
    return "top-right";
  }
  if (place === "bottom-center" && footer) {
    return "bottom-right";
  }
  return place;
}

/** Collect the page options after the header and footer texts are known. */
export function printPage(
  file: PdfFile,
  header: string,
  footer: string,
  lang: Lang,
  customFont: string | null,
): PrintPage {
  return {
    marginMm: file.marginMm,
    fontPt: file.fontPt,
    fontFamily: fontFamily(customFont ?? ""),
    header: header.trim(),
    footer: footer.trim(),
    pageNumber: file.pageNumber,
    pageNumberPlace: file.pageNumberPlace,
    pageNumberFormat: file.pageNumberFormat,
    hideHeaderFooterFirst: file.hideHeaderFooterFirst,
    pageNumberFirst: file.pageNumberFirst,
    watermark: file.watermark,
    lang,
  };
}

function pageNumberOnTop(page: PrintPage): boolean {
  return page.pageNumber && page.pageNumberPlace.startsWith("top");
}

function pageNumberOnBottom(page: PrintPage): boolean {
  return page.pageNumber && page.pageNumberPlace.startsWith("bottom");
}

function marginBoxCss(place: PageNumberPlace, content: string, page: PrintPage, color = "#1c1c1c"): string {
  return `@${place} { content: ${content}; color: ${color}; font-family: ${page.fontFamily}; font-size: ${page.fontPt}pt; }`;
}

/** Top-right, unless the page number already sits there. Then the mark moves left. */
function watermarkPlace(
  page: PrintPage,
  header: string,
  footer: string,
  showNumber: boolean,
): PageNumberPlace {
  if (showNumber && resolvedPagePlace(page.pageNumberPlace, header, footer) === "top-right") {
    return "top-left";
  }
  return "top-right";
}

function watermarkColor(watermark: Watermark): string {
  if (watermark === "faint") {
    return "rgba(28, 28, 28, 0.15)";
  }
  return "#1c1c1c";
}

function quotedContent(text: string): string {
  if (!text) {
    return "none";
  }
  return `"${escapeCssContent(text)}"`;
}

function boxesForPage(
  page: PrintPage,
  header: string,
  footer: string,
  showNumber: boolean,
): string {
  const place = showNumber ? resolvedPagePlace(page.pageNumberPlace, header, footer) : null;
  const numberCss = pageNumberCss(page.pageNumberFormat, page.lang);
  const markBox = page.watermark === "hidden" ? null : watermarkPlace(page, header, footer, showNumber);
  const rules: string[] = [];
  for (const box of marginBoxes) {
    let content = "none";
    let color = "#1c1c1c";
    if (box === "top-center") {
      content = quotedContent(header);
    }
    if (box === "bottom-center") {
      content = quotedContent(footer);
    }
    if (place === box) {
      content = numberCss;
    }
    if (markBox === box && content === "none") {
      content = '"Latebra"';
      color = watermarkColor(page.watermark);
    }
    rules.push(marginBoxCss(box, content, page, color));
  }
  return rules.join(" ");
}

/** A4 page rule with header, footer, page number, Latebra mark, and first-page switches. */
export function printPageCss(page: PrintPage): string {
  const top = page.header || pageNumberOnTop(page) ? page.marginMm + extraMarginMm : page.marginMm;
  const bottom =
    page.footer || pageNumberOnBottom(page) ? page.marginMm + extraMarginMm : page.marginMm;
  const side = page.marginMm;
  const allPages = boxesForPage(page, page.header, page.footer, page.pageNumber);
  const firstHeader = page.hideHeaderFooterFirst ? "" : page.header;
  const firstFooter = page.hideHeaderFooterFirst ? "" : page.footer;
  const firstNumber = page.pageNumber && page.pageNumberFirst;
  const firstPage = boxesForPage(page, firstHeader, firstFooter, firstNumber);
  return [
    `@page { size: A4; margin: ${top}mm ${side}mm ${bottom}mm ${side}mm; ${allPages} }`,
    `@page :first { ${firstPage} }`,
  ].join(" ");
}

/** Fail at startup in dev if defaults, clamps, or the document title drift. */
function checkPdf(): void {
  if (defaultPdf.marginMm !== 20 || defaultPdf.fontPt !== 12) {
    throw new Error("pdf failed: default margin or font");
  }
  if (defaultPdf.pageNumberPlace !== "bottom-center" || defaultPdf.pageNumber) {
    throw new Error("pdf failed: default page number");
  }
  if (!defaultPdf.pageNumberFirst || defaultPdf.headingColor !== "#1C1C1C") {
    throw new Error("pdf failed: default first page or heading color");
  }
  if (defaultPdf.watermark !== "normal") {
    throw new Error("pdf failed: default watermark");
  }
  if (normalizePdf({ watermark: "loud" as Watermark }).watermark !== "normal") {
    throw new Error("pdf failed: broken watermark");
  }
  if (normalizePdf({}).watermark !== "normal") {
    throw new Error("pdf failed: missing watermark");
  }
  if (clampMargin(20, 20) !== 20 || clampMargin(9, 20) !== 20 || clampMargin(31, 18) !== 18) {
    throw new Error("pdf failed: margin clamp");
  }
  if (clampFontPt(12, 12) !== 12 || clampFontPt(8, 12) !== 12 || clampFontPt(17, 11) !== 11) {
    throw new Error("pdf failed: font clamp");
  }
  if (documentTitle(null, "Untitled") !== "Untitled") {
    throw new Error("pdf failed: untitled note");
  }
  if (documentTitle("C:\\notes\\cuaderno.md", "Untitled") !== "cuaderno") {
    throw new Error("pdf failed: strip .md");
  }
  if (documentTitle("/tmp/notes.md", "Untitled") !== "notes") {
    throw new Error("pdf failed: unix path");
  }
  const defaults = printBody(defaultPdf, null);
  if (defaults.numbered || defaults.hideCheckboxes || defaults.hideCode) {
    throw new Error("pdf failed: default print body flags");
  }
  if (defaults.headingColor !== "#1C1C1C" || defaults.fontPt !== 12 || defaults.marginMm !== 20) {
    throw new Error("pdf failed: default print body look");
  }
  if (defaults.fontFamily !== '"Segoe UI", sans-serif') {
    throw new Error("pdf failed: built-in print font");
  }
  if (printBody(defaultPdf, "Georgia").fontFamily !== '"Georgia", "Segoe UI", sans-serif') {
    throw new Error("pdf failed: custom print font");
  }
  const hidden = printBody(
    { ...defaultPdf, numberHeadings: true, hideCheckboxes: true, hideCodeBlocks: true },
    null,
  );
  if (!hidden.numbered || !hidden.hideCheckboxes || !hidden.hideCode) {
    throw new Error("pdf failed: print body hide flags");
  }
  if (resolveHeader("none", "Notes", "Title", "Custom") !== "") {
    throw new Error("pdf failed: empty header");
  }
  if (resolveHeader("name", "Notes", "Title", "Custom") !== "Notes") {
    throw new Error("pdf failed: name header");
  }
  if (resolveHeader("heading", "Notes", "Section", "Custom") !== "Section") {
    throw new Error("pdf failed: heading header");
  }
  if (resolveHeader("custom", "Notes", "Title", "Draft") !== "Draft") {
    throw new Error("pdf failed: custom header");
  }
  if (resolveHeader("heading", "Notes", "", "Custom") !== "") {
    throw new Error("pdf failed: note without headings");
  }
  if (escapeCssContent('Say "hi"\\now') !== 'Say \\"hi\\"\\\\now') {
    throw new Error("pdf failed: css escape");
  }
  if (resolvedPagePlace("top-center", "Title", "") !== "top-right") {
    throw new Error("pdf failed: header collision");
  }
  if (resolvedPagePlace("bottom-center", "", "End") !== "bottom-right") {
    throw new Error("pdf failed: footer collision");
  }
  if (resolvedPagePlace("top-center", "", "") !== "top-center") {
    throw new Error("pdf failed: free center number");
  }
  if (pageNumberCss("plain", "es") !== "counter(page)") {
    throw new Error("pdf failed: plain page number");
  }
  if (pageNumberCss("total", "en") !== 'counter(page) " / " counter(pages)') {
    throw new Error("pdf failed: total page number");
  }
  if (pageNumberCss("word", "en") !== '"Page " counter(page)') {
    throw new Error("pdf failed: english page word");
  }
  if (pageNumberCss("word", "es") !== '"Página " counter(page)') {
    throw new Error("pdf failed: spanish page word");
  }
  if (pageNumberCss("word", "fr") !== '"Page " counter(page)') {
    throw new Error("pdf failed: french page word");
  }
  const plainPage = printPage(defaultPdf, "", "", "en", null);
  const plainCss = printPageCss(plainPage);
  if (!plainCss.includes("margin: 20mm 20mm 20mm 20mm")) {
    throw new Error("pdf failed: default page margin");
  }
  if (!plainCss.includes('@top-right { content: "Latebra"; color: #1c1c1c')) {
    throw new Error("pdf failed: normal watermark");
  }
  const faintCss = printPageCss(printPage({ ...defaultPdf, watermark: "faint" }, "", "", "en", null));
  if (!faintCss.includes('@top-right { content: "Latebra"; color: rgba(28, 28, 28, 0.15)')) {
    throw new Error("pdf failed: faint watermark");
  }
  const hiddenCss = printPageCss(printPage({ ...defaultPdf, watermark: "hidden" }, "", "", "en", null));
  if (hiddenCss.includes("Latebra")) {
    throw new Error("pdf failed: hidden watermark");
  }
  const markClash = printPageCss(
    printPage({ ...defaultPdf, pageNumber: true, pageNumberPlace: "top-right" }, "", "", "en", null),
  );
  if (
    !markClash.includes("@top-right { content: counter(page)") ||
    !markClash.includes('@top-left { content: "Latebra"')
  ) {
    throw new Error("pdf failed: watermark moves left");
  }
  const headerCss = printPageCss(printPage({ ...defaultPdf, headerSource: "name" }, "Notes", "", "en", null));
  if (!headerCss.includes("margin: 28mm 20mm 20mm 20mm") || !headerCss.includes('@top-center { content: "Notes"')) {
    throw new Error("pdf failed: header margin");
  }
  const footerCss = printPageCss(printPage(defaultPdf, "", "End", "en", null));
  if (!footerCss.includes("margin: 20mm 20mm 28mm 20mm") || !footerCss.includes('@bottom-center { content: "End"')) {
    throw new Error("pdf failed: footer margin");
  }
  const numberCss = printPageCss(
    printPage({ ...defaultPdf, pageNumber: true, pageNumberPlace: "bottom-right" }, "", "", "es", null),
  );
  if (!numberCss.includes("margin: 20mm 20mm 28mm 20mm") || !numberCss.includes("@bottom-right { content: counter(page)")) {
    throw new Error("pdf failed: number-only margin");
  }
  const clashCss = printPageCss(
    printPage(
      { ...defaultPdf, pageNumber: true, pageNumberPlace: "top-center", pageNumberFormat: "word" },
      "Notes",
      "",
      "es",
      null,
    ),
  );
  if (!clashCss.includes('@top-center { content: "Notes"') || !clashCss.includes('@top-right { content: "Página " counter(page)')) {
    throw new Error("pdf failed: center collision css");
  }
  if (!clashCss.includes('@top-left { content: "Latebra"')) {
    throw new Error("pdf failed: watermark yields to the moved number");
  }
  const firstCss = printPageCss(
    printPage(
      {
        ...defaultPdf,
        pageNumber: true,
        pageNumberPlace: "top-center",
        hideHeaderFooterFirst: true,
        pageNumberFirst: true,
      },
      "Notes",
      "End",
      "en",
      null,
    ),
  );
  const firstOnly = firstCss.split("@page :first")[1] ?? "";
  if (!firstOnly.includes("@top-center { content: counter(page)")) {
    throw new Error("pdf failed: first page number returns to center");
  }
  if (!firstOnly.includes('@top-right { content: "Latebra"')) {
    throw new Error("pdf failed: first page keeps the watermark");
  }
  const noFirstNumber = printPageCss(
    printPage({ ...defaultPdf, pageNumber: true, pageNumberFirst: false }, "", "", "en", null),
  );
  const hiddenFirst = noFirstNumber.split("@page :first")[1] ?? "";
  if (!hiddenFirst.includes("@bottom-center { content: none")) {
    throw new Error("pdf failed: hide first page number");
  }
  if (typeof document !== "undefined") {
    const box = document.createElement("div");
    box.innerHTML = "<p>Intro</p><h2>Section</h2>";
    if (firstHeading(box) !== "Section") {
      throw new Error("pdf failed: first heading");
    }
    box.innerHTML = "<p>No titles</p>";
    if (firstHeading(box) !== "") {
      throw new Error("pdf failed: missing heading");
    }
  }
}

if (import.meta.env.DEV && typeof window !== "undefined") {
  checkPdf();
}
