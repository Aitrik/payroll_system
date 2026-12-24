/** Adds one-off items, ESI, professional tax and income tax to someone's monthly pay. No database access. */
import { ADJUSTMENT_KINDS, type Adjustment } from "./adjustments.js";
import { employeeEsi } from "./deductions/esi.js";
import { monthlyTds } from "./deductions/income-tax.js";
import { professionalTax } from "./deductions/professional-tax.js";
import type { Pay } from "./payroll-calculation.js";

export interface PayslipInput {
  pay: Pay;
  /** The monthly pay for a full month. */
  fullGrossPaise: bigint;
  paidDays: number;
  period: string;
  adjustments: Adjustment[];
  esi: { coveredEarlier: boolean } | null;
  professionalTax: { state: string | null; gender: "male" | "female" | "other" | null; dateOfBirth: Date | null } | null;
  tds:
    | { method: "fixed"; amountPaise: bigint }
    | { method: "automatic"; earlierIncomePaise: bigint; earlierTdsPaise: bigint; laterMonthsPaise: bigint[]; hasPan: boolean }
    | null;
}

export interface Payslip extends Pay {
  taxablePaise: bigint;
}

const rupees = (paise: bigint) => Number(paise) / 100;

export function completePayslip(input: PayslipInput): Payslip {
  const { pay, period, adjustments } = input;
  const slip: Payslip = { ...pay, components: [...pay.components], taxablePaise: pay.grossPaise };
  let esiWages = pay.grossPaise;
  // A company may already have its own component for one of these. Never deduct it twice.
  const ownCodes = new Set(pay.components.filter((c) => c.componentType === "deduction").map((c) => c.componentCode.toUpperCase()));

  const add = (code: string, name: string, type: "earning" | "deduction", amountPaise: bigint) => {
    slip.components.push({ componentId: null, componentName: name, componentCode: code, componentType: type, amountPaise });
    if (type === "earning") slip.grossPaise += amountPaise;
    else slip.deductionsPaise += amountPaise;
  };
  const addItems = (type: "earning" | "deduction") => {
    for (const { kind, label, amountPaise } of adjustments) {
      const rule = ADJUSTMENT_KINDS[kind];
      if (rule.type !== type) continue;
      add(`ADJ_${kind.toUpperCase()}`, label ? `${rule.name} (${label})` : rule.name, type, amountPaise);
      if (rule.taxable) slip.taxablePaise += amountPaise;
      if (rule.esi) esiWages += amountPaise;
    }
  };

  // No salary set: show the Basic from the employee record as a line once there is anything beside it.
  const noSalary = pay.components.length === 0;
  addItems("earning");

  if (input.esi && !ownCodes.has("ESI")) {
    const amount = employeeEsi({
      fullWagesPaise: input.fullGrossPaise, wagesPaise: esiWages, paidDays: input.paidDays, coveredEarlier: input.esi.coveredEarlier,
    });
    if (amount !== null) add("ESI", "ESI", "deduction", amount);
  }
  if (input.professionalTax && !ownCodes.has("PT")) {
    const amount = professionalTax(input.professionalTax.state, period, slip.taxablePaise, input.professionalTax);
    if (amount > 0n) add("PT", "Professional tax", "deduction", amount);
  }
  addItems("deduction");

  if (input.tds && !ownCodes.has("TDS")) {
    const { tds } = input;
    const amount =
      tds.method === "fixed"
        ? slip.taxablePaise > 0n ? tds.amountPaise : 0n
        : BigInt(monthlyTds({
            earlierIncome: rupees(tds.earlierIncomePaise), earlierTds: rupees(tds.earlierTdsPaise), thisMonth: rupees(slip.taxablePaise),
            laterMonths: tds.laterMonthsPaise.map(rupees), hasPan: tds.hasPan,
          })) * 100n;
    if (amount > 0n) add("TDS", "Income tax (TDS)", "deduction", amount);
  }

  if (noSalary && slip.components.length > 0) {
    slip.components.unshift({
      componentId: null, componentName: "Basic", componentCode: "NO_SALARY", componentType: "earning", amountPaise: pay.grossPaise,
    });
  }
  return slip;
}
