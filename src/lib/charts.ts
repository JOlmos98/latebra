import Chart, { type ChartConfiguration } from "chart.js/auto";

/** Text, border, and accent colors painted on one chart. */
export type ChartColors = {
  text: string;
  border: string;
  accent: string;
};

/** Paper colors. The print sheet is hidden on screen, so its CSS variables are the wrong theme. */
export const paperChartColors: ChartColors = {
  text: "#1c1c1c",
  border: "#d5d5cf",
  accent: "#2f5d50",
};

/** Chart.js config from a note. Null when the block is not a plain JSON chart. */
export function parseChart(source: string): ChartConfiguration | null {
  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch {
    return null;
  }
  if (!isChartConfig(value)) {
    return null;
  }
  return value;
}

/** An object with a type string and a data object. Options, if present, are an object too. */
function isChartConfig(value: unknown): value is ChartConfiguration {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  if (typeof record.type !== "string" || record.type === "") {
    return false;
  }
  if (record.data === null || typeof record.data !== "object" || Array.isArray(record.data)) {
    return false;
  }
  if (
    record.options !== undefined &&
    (record.options === null || typeof record.options !== "object" || Array.isArray(record.options))
  ) {
    return false;
  }
  return true;
}

/** Preview text, border, and accent, so the chart follows the active theme. */
export function colorsFromPreview(root: HTMLElement): ChartColors {
  const style = getComputedStyle(root);
  const text = style.getPropertyValue("--text").trim() || style.color || "#1c1c1c";
  const border = style.getPropertyValue("--border").trim() || "#d5d5cf";
  const accent = style.getPropertyValue("--accent").trim() || "#2f5d50";
  return { text, border, accent };
}

/** Drop Chart.js instances under root before the HTML is replaced. */
export function destroyCharts(root: HTMLElement): void {
  const canvases = root.querySelectorAll("canvas");
  for (const canvas of canvases) {
    const chart = Chart.getChart(canvas);
    if (chart) {
      chart.destroy();
    }
  }
}

/**
Draw every chart block under root.
colors defaults to the preview theme. The PDF sheet passes paper colors.
*/
export function mountCharts(root: HTMLElement, colors?: ChartColors): void {
  const painted = colors ?? colorsFromPreview(root);
  const blocks = root.querySelectorAll(".chart-block");
  for (const block of blocks) {
    if (!(block instanceof HTMLElement)) {
      continue;
    }
    mountOne(block, painted);
  }
}

/** One canvas. A bad config leaves the block marked as an error. */
function mountOne(block: HTMLElement, colors: ChartColors): void {
  const canvas = block.querySelector("canvas");
  const sourceNode = block.querySelector(".chart-source");
  if (!(canvas instanceof HTMLCanvasElement) || !sourceNode) {
    return;
  }

  const existing = Chart.getChart(canvas);
  if (existing) {
    existing.destroy();
  }

  const config = parseChart(sourceNode.textContent ?? "");
  if (!config) {
    block.classList.add("chart-failed");
    return;
  }

  const options = chartOptions(config.options, colors);
  const data = paintDatasets(config.data, colors.accent);
  try {
    new Chart(canvas, {
      type: config.type,
      data,
      options,
    });
  } catch {
    block.classList.add("chart-failed");
  }
}

/** Fill missing dataset colors with the theme accent. A color already in the note stays. */
function paintDatasets(
  data: ChartConfiguration["data"],
  accent: string,
): ChartConfiguration["data"] {
  const datasets = data.datasets;
  if (!Array.isArray(datasets)) {
    return data;
  }
  return {
    ...data,
    datasets: datasets.map((dataset) => {
      const next = { ...dataset };
      if (next.backgroundColor === undefined) {
        next.backgroundColor = accent;
      }
      if (next.borderColor === undefined) {
        next.borderColor = accent;
      }
      return next;
    }),
  };
}

/** Live preview stays still, fills the box, and uses the theme unless the note set a color. */
function chartOptions(
  source: ChartConfiguration["options"],
  colors: ChartColors,
): ChartConfiguration["options"] {
  const options: Record<string, unknown> = { ...(source ?? {}) };
  if (options.color === undefined) {
    options.color = colors.text;
  }
  if (options.borderColor === undefined) {
    options.borderColor = colors.border;
  }
  options.responsive = true;
  options.maintainAspectRatio = false;
  options.animation = false;
  return options as ChartConfiguration["options"];
}

/** Fail at startup in dev if JSON charts are accepted or rejected wrongly. */
function checkParseChart(): void {
  const bar = parseChart(
    '{ "type": "bar", "data": { "labels": ["A"], "datasets": [{ "data": [1] }] } }',
  );
  if (!bar || bar.type !== "bar") {
    throw new Error("chart parse failed: a bar chart should parse");
  }
  if (parseChart("{ nope") !== null) {
    throw new Error("chart parse failed: broken JSON should be null");
  }
  if (parseChart('{ "type": "bar" }') !== null) {
    throw new Error("chart parse failed: missing data should be null");
  }
  if (parseChart('["bar"]') !== null) {
    throw new Error("chart parse failed: an array should be null");
  }
}

/** Fail at startup in dev if a mounted canvas does not become a Chart.js instance. */
function checkMountChart(): void {
  const host = document.createElement("div");
  host.innerHTML =
    '<div class="chart-block"><canvas></canvas><pre class="chart-source">{ "type": "bar", "data": { "labels": ["A"], "datasets": [{ "data": [1] }] } }</pre></div>';
  document.body.appendChild(host);
  mountCharts(host, paperChartColors);
  const canvas = host.querySelector("canvas");
  const drawn = canvas instanceof HTMLCanvasElement ? Chart.getChart(canvas) : undefined;
  const fill = drawn?.data.datasets[0]?.backgroundColor;
  destroyCharts(host);
  host.remove();
  if (!drawn) {
    throw new Error("chart mount failed: the canvas should hold a Chart.js instance");
  }
  if (fill !== paperChartColors.accent) {
    throw new Error("chart mount failed: a dataset without color should use the accent");
  }
}

if (import.meta.env.DEV) {
  checkParseChart();
  if (typeof window !== "undefined") {
    checkMountChart();
  }
}
