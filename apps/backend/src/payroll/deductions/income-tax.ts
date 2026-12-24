/** Income tax deducted from salary (TDS), under the new regime. In rupees. No database access. */

/** The rates of tax year 2026-27, which are also those of 2025-26. Check them after each Budget. */
const STANDARD_DEDUCTION = 75_000;
const SLABS = [
  { above: 2_400_000, rate: 0.3 }, { above: 2_000_000, rate: 0.25 }, { above: 1_600_000, rate: 0.2 },
  { above: 1_200_000, rate: 0.15 }, { above: 800_000, rate: 0.1 }, { above: 400_000, rate: 0.05 },
];
/** No tax up to this taxable income. Just above it, the tax is never more than the income above it. */
const REBATE_LIMIT = 1_200_000;
const SURCHARGES = [
  { above: 20_000_000, rate: 0.25 }, { above: 10_000_000, rate: 0.15 }, { above: 5_000_000, rate: 0.1 },
];
const CESS = 0.04;
/** Deducted at least at this rate, without cess, when there is no PAN and tax is due. */
const NO_PAN_RATE = 0.2;

function slabTax(income: number): number {
  let tax = 0;
  let top = income;
  for (const { above, rate } of SLABS) {
    if (top > above) {
      tax += (top - above) * rate;
      top = above;
    }
  }
  return tax;
}

function withSurcharge(income: number): number {
  const tax = slabTax(income);
  const index = SURCHARGES.findIndex((s) => income > s.above);
  if (index < 0) return tax;
  const { above, rate } = SURCHARGES[index];
  // A little more income must never cost more than that income.
  const atThreshold = slabTax(above) * (1 + (SURCHARGES[index + 1]?.rate ?? 0));
  return Math.min(tax * (1 + rate), atThreshold + income - above);
}

/** Tax for a whole year on this much salary, with cess, before any deduction already made. */
export function annualTax(salary: number): number {
  // Taxable income is rounded to ten rupees.
  const income = Math.round(Math.max(0, salary - STANDARD_DEDUCTION) / 10) * 10;
  if (income <= REBATE_LIMIT) return 0;
  return Math.round(Math.min(withSurcharge(income), income - REBATE_LIMIT) * (1 + CESS));
}

export interface TdsInput {
  /** Taxable salary earlier in the financial year, and the tax already deducted from it. */
  earlierIncome: number;
  earlierTds: number;
  thisMonth: number;
  /** Expected taxable salary of each later month of the year in which they are employed. */
  laterMonths: number[];
  hasPan: boolean;
}

/** This month's share of the year's tax: what is still due, spread evenly over the months left. */
export function monthlyTds({ earlierIncome, earlierTds, thisMonth, laterMonths, hasPan }: TdsInput): number {
  if (thisMonth <= 0) return 0;
  const later = laterMonths.filter((m) => m > 0);
  const tax = annualTax(earlierIncome + thisMonth + later.reduce((sum, m) => sum + m, 0));
  if (tax === 0) return 0;
  const share = Math.round(Math.max(0, tax - earlierTds) / (later.length + 1));
  return hasPan ? share : Math.max(share, Math.round(thisMonth * NO_PAN_RATE));
}

/** True when this yearly salary would be taxed at all. */
export const isTaxed = (yearlySalary: number) => annualTax(yearlySalary) > 0;
