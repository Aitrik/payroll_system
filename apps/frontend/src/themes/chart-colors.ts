/**
 * Chart colours, in a fixed order checked for colour blindness.
 * A series keeps its colour everywhere: never pick by rank or position.
 */
export const chartColors = {
  gross: "var(--chart-1)",
  deductions: "var(--chart-2)",
  net: "var(--chart-3)",
  grid: "var(--chart-grid)",
} as const;

export const categoryColors = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
] as const;

export const otherColor = "var(--chart-other)";
