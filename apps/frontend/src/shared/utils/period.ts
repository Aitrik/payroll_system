/** Payroll months are stored as YYYYMM, and Indian financial years run April to March. */
export function toPeriod(year: number, month: number): string {
  return `${year}${String(month).padStart(2, "0")}`;
}

export function currentPeriod(now = new Date()): string {
  return toPeriod(now.getFullYear(), now.getMonth() + 1);
}

export function financialYearOf(period: string): string {
  const year = Number(period.slice(0, 4));
  const start = Number(period.slice(4)) >= 4 ? year : year - 1;
  return `${start}-${start + 1}`;
}

export function formatPeriod(period: string, month: "long" | "short" = "long"): string {
  if (!/^\d{4}(0[1-9]|1[0-2])$/.test(period)) return period;
  return new Date(Number(period.slice(0, 4)), Number(period.slice(4)) - 1, 1).toLocaleDateString("en-IN", {
    month,
    year: "numeric",
  });
}

/** The month some months later, or earlier with a negative number. */
export function addMonths(period: string, months: number): string {
  const date = new Date(Number(period.slice(0, 4)), Number(period.slice(4)) - 1 + months, 1);
  return toPeriod(date.getFullYear(), date.getMonth() + 1);
}

/** The first and last day of a month, as YYYY-MM-DD. */
export function periodDates(period: string): { from: string; to: string } {
  const [year, month] = [period.slice(0, 4), period.slice(4)];
  const days = new Date(Number(year), Number(month), 0).getDate();
  return { from: `${year}-${month}-01`, to: `${year}-${month}-${days}` };
}

export const MONTHS = Array.from({ length: 12 }, (_, i) => ({
  value: String(i + 1),
  label: new Date(2026, i, 1).toLocaleDateString("en-IN", { month: "long" }),
}));
