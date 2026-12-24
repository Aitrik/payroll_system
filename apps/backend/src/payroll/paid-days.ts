/** Works out which part of a month someone is paid for. No database access. */

export interface PaidDays {
  /** What a day's pay is divided by: the calendar days in the month. */
  monthDays: number;
  /** Days in the month between joining and leaving, both included. */
  employedDays: number;
  unpaidLeaveDays: number;
  paidDays: number;
}

const DAY = 86_400_000;

export function paidDaysOf(month: { start: Date; end: Date }, joined: Date, left: Date | null, unpaidLeaveDays: number): PaidDays {
  const days = (from: number, to: number) => Math.max(0, Math.round((to - from) / DAY) + 1);
  const monthDays = days(month.start.getTime(), month.end.getTime());
  const from = Math.max(month.start.getTime(), joined.getTime());
  const to = left ? Math.min(month.end.getTime(), left.getTime()) : month.end.getTime();
  const employedDays = days(from, to);
  return { monthDays, employedDays, unpaidLeaveDays, paidDays: Math.max(0, employedDays - unpaidLeaveDays) };
}

/** The part of a full month's amount that was earned, to the nearest paisa. Days can be halves. */
export function earnedPart(paise: bigint, { paidDays, monthDays }: Pick<PaidDays, "paidDays" | "monthDays">): bigint {
  if (paidDays >= monthDays) return paise;
  const halves = BigInt(Math.round(paidDays * 2));
  const total = BigInt(monthDays * 2);
  return (paise * halves * 2n + total) / (total * 2n);
}
