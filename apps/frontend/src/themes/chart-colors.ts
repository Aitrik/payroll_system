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

/** For the cards with one figure. Pay has the same colours as in the charts. */
export const statColors = {
  gross: chartColors.gross,
  deductions: chartColors.deductions,
  net: chartColors.net,
  people: "var(--stat-people)",
  attendance: "var(--chart-5)",
  clients: "var(--chart-4)",
  projects: "var(--stat-projects)",
  domains: "var(--stat-domains)",
  hosting: "var(--chart-2)",
  good: "var(--success)",
  waiting: "var(--warning)",
  info: "var(--info)",
  bad: "var(--destructive)",
} as const;

export const categoryColors = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
] as const;

export const otherColor = "var(--chart-other)";
