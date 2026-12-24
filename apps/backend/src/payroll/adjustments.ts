import type { PayAdjustmentKind } from "@prisma/client";

interface KindRule {
  name: string;
  type: "earning" | "deduction";
  /** Counts as salary income for income tax and professional tax. */
  taxable: boolean;
  /** Counts as wages for the ESI contribution. A yearly bonus doesn't. */
  esi: boolean;
}

const earning = (name: string, taxable: boolean, esi: boolean): KindRule => ({ name, type: "earning", taxable, esi });
const deduction = (name: string): KindRule => ({ name, type: "deduction", taxable: false, esi: false });

export const ADJUSTMENT_KINDS: Record<PayAdjustmentKind, KindRule> = {
  bonus: earning("Bonus", true, false),
  incentive: earning("Incentive", true, true),
  overtime: earning("Overtime", true, true),
  arrears: earning("Arrears", true, true),
  // Money given back or lent isn't income.
  reimbursement: earning("Reimbursement", false, false),
  advance_paid: earning("Advance paid", false, false),
  advance_recovery: deduction("Advance recovered"),
  fine: deduction("Fine"),
  other_deduction: deduction("Other deduction"),
};

export interface Adjustment {
  kind: PayAdjustmentKind;
  label: string | null;
  amountPaise: bigint;
}
