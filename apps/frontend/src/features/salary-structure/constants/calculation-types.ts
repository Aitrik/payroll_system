export const CALCULATION_TYPES = ["pct_of_ctc", "pct_of_basic", "flat", "residual", "pct_of_gross", "statutory_pf"] as const;
export type CalculationType = (typeof CALCULATION_TYPES)[number];
export type ComponentType = "earning" | "deduction";

export const CALCULATION_LABELS: Record<CalculationType, string> = {
  pct_of_ctc: "% of CTC",
  pct_of_basic: "% of Basic",
  flat: "Fixed amount a month",
  residual: "Balance of CTC",
  pct_of_gross: "% of gross pay",
  statutory_pf: "Provident Fund (PF)",
};

export const CALCULATION_HINTS: Partial<Record<CalculationType, string>> = {
  residual: "Monthly CTC minus all other earnings. Usually the special allowance.",
  statutory_pf: "Worked out by the system: 12% of Basic, up to ₹3,000 a month (₹1,800 before October 2026).",
};

/**
 * What the payroll calculation really supports. Any other combination would be
 * accepted by the backend and then silently pay ₹0 (FIX-13 in PROJECT_LOG.md).
 */
export const CALCULATIONS_BY_TYPE: Record<ComponentType, readonly CalculationType[]> = {
  earning: ["pct_of_ctc", "pct_of_basic", "flat", "residual"],
  deduction: ["statutory_pf", "pct_of_basic", "pct_of_gross", "flat"],
};

export const hasOwnValue = (type: CalculationType) => type !== "residual" && type !== "statutory_pf";

/** Earnings whose code starts with this count as Basic, which PF depends on. */
export const BASIC_CODE = "BASIC";
