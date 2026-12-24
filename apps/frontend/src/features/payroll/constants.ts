/** One-off items for one month, in the order the form offers them. */
export const ADJUSTMENT_KINDS = [
  { value: "bonus", label: "Bonus" },
  { value: "incentive", label: "Incentive" },
  { value: "overtime", label: "Overtime" },
  { value: "arrears", label: "Arrears" },
  { value: "reimbursement", label: "Reimbursement (not taxed)" },
  { value: "advance_paid", label: "Advance paid (not taxed)" },
  { value: "advance_recovery", label: "Advance recovered (deduction)" },
  { value: "fine", label: "Fine (deduction)" },
  { value: "other_deduction", label: "Other deduction" },
] as const;
