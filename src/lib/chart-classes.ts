const CHART_FILL_CLASSES = [
  "fill-chart-1",
  "fill-chart-2",
  "fill-chart-3",
  "fill-chart-4",
  "fill-chart-5",
] as const;

const CHART_BG_CLASSES = [
  "bg-chart-1",
  "bg-chart-2",
  "bg-chart-3",
  "bg-chart-4",
  "bg-chart-5",
] as const;

function chartIndex(index: number): number {
  if (!Number.isFinite(index)) return 0;
  const normalized = Math.abs(Math.trunc(index)) % CHART_FILL_CLASSES.length;
  return normalized;
}

export function getChartFillClass(index: number): string {
  return CHART_FILL_CLASSES[chartIndex(index)] ?? CHART_FILL_CLASSES[0];
}

export function getChartBgClass(index: number): string {
  return CHART_BG_CLASSES[chartIndex(index)] ?? CHART_BG_CLASSES[0];
}
