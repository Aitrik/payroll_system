/** Employee State Insurance: the employee's share. No database access. */

/** Full monthly wages above this are not covered. Checked December 2026. */
export const ESI_CEILING_PAISE = 21_000_00n;
/** Someone earning this much a day or less pays nothing themselves. */
const EXEMPT_DAILY_PAISE = 176_00n;

/** Contribution periods run April to September and October to March. Returns the first month, as YYYYMM. */
export function esiPeriodStart(period: string): string {
  const year = Number(period.slice(0, 4));
  const month = Number(period.slice(4));
  if (month >= 10) return `${year}10`;
  return month >= 4 ? `${year}04` : `${year - 1}10`;
}

interface EsiInput {
  /** The monthly wage for a full month, which decides whether someone is covered. */
  fullWagesPaise: bigint;
  /** What was earned this month, with overtime. */
  wagesPaise: bigint;
  paidDays: number;
  /** Once covered, a person stays covered until the contribution period ends, even after a raise. */
  coveredEarlier: boolean;
}

/** 0.75% of wages, rounded up to a whole rupee. Null when the person isn't covered. */
export function employeeEsi({ fullWagesPaise, wagesPaise, paidDays, coveredEarlier }: EsiInput): bigint | null {
  if (wagesPaise <= 0n || (!coveredEarlier && fullWagesPaise > ESI_CEILING_PAISE)) return null;
  if (paidDays > 0 && Number(wagesPaise) / paidDays <= Number(EXEMPT_DAILY_PAISE)) return 0n;
  // 0.75% of paise, in whole rupees: divide by 10,000 for the rate and by 100 for rupees.
  return ((wagesPaise * 75n + 999_999n) / 1_000_000n) * 100n;
}
