/**
 * Works out one employee's monthly pay. No database access, so it can be tested
 * against hand-checked payslips.
 */
import { earnedPart, type PaidDays } from "./paid-days.js";

export interface PayComponent {
  /** Null for Basic only salaries, which have no salary components behind them. */
  componentId: bigint | null;
  componentName: string;
  componentCode: string;
  componentType: "earning" | "deduction";
  amountPaise: bigint;
}

export interface Pay {
  components: PayComponent[];
  basicPaise: bigint;
  grossPaise: bigint;
  deductionsPaise: bigint;
}

export interface StructureItem {
  displayOrder: number;
  valueOverride: { toNumber(): number } | null;
  component: {
    id: bigint;
    name: string;
    code: string;
    type: string;
    calculationType: string;
    defaultValue: { toNumber(): number };
  };
}

/**
 * PF wage ceilings, newest first. The ceiling rose on 17 Sep 2026; a month uses the one
 * in force on its first day, so September 2026 still uses the old one.
 */
const PF_CEILINGS = [
  { fromPeriod: "202610", ceilingPaise: 25_000_00n },
  { fromPeriod: "000000", ceilingPaise: 15_000_00n },
];

/** Employee PF: 12% of Basic, on no more than the wage ceiling. `period` is YYYYMM. */
export function employeePf(basicPaise: bigint, period: string): bigint {
  const { ceilingPaise } = PF_CEILINGS.find((c) => period >= c.fromPeriod)!;
  const wages = basicPaise < ceilingPaise ? basicPaise : ceilingPaise;
  return percentOf(wages, 12);
}

/** Components whose code starts with BASIC make up the Basic that PF and "% of Basic" use. */
export const isBasicCode = (code: string) => code.toUpperCase().startsWith("BASIC");

const percentOf = (paise: bigint, percent: number) => BigInt(Math.round((Number(paise) * percent) / 100));
const rupees = (value: number) => BigInt(Math.round(value * 100));

export function payFromBasicOnly(monthlyBasicPaise: bigint, pfApplicable: boolean, period: string, days: PaidDays): Pay {
  const basicPaise = earnedPart(monthlyBasicPaise, days);
  const pfPaise = pfApplicable ? employeePf(basicPaise, period) : 0n;
  const components: PayComponent[] = [
    { componentId: null, componentName: "Basic", componentCode: "BASIC", componentType: "earning", amountPaise: basicPaise },
  ];
  if (pfApplicable) {
    components.push({
      componentId: null, componentName: "Provident Fund", componentCode: "PF", componentType: "deduction", amountPaise: pfPaise,
    });
  }
  return { components, basicPaise, grossPaise: basicPaise, deductionsPaise: pfPaise };
}

/**
 * Earnings are worked out for a full month and then cut to the days paid. Deductions follow:
 * PF and percentages use what was earned, while fixed amounts stay whole if anything was earned.
 */
export function payFromStructure(items: StructureItem[], annualCtcPaise: bigint, period: string, days: PaidDays): Pay {
  const monthlyCtcPaise = annualCtcPaise / 12n;
  const sorted = [...items].sort((a, b) => a.displayOrder - b.displayOrder);
  const components: PayComponent[] = [];
  // Full month first; cut to the days paid once all earnings are known.
  let basicPaise = 0n;
  let grossPaise = 0n;
  let deductionsPaise = 0n;

  const valueOf = (item: StructureItem) => (item.valueOverride ?? item.component.defaultValue).toNumber();
  const add = ({ component }: StructureItem, amountPaise: bigint) => {
    if (component.type === "earning") grossPaise += amountPaise;
    else deductionsPaise += amountPaise;
    components.push({
      componentId: component.id,
      componentName: component.name,
      componentCode: component.code,
      componentType: component.type as "earning" | "deduction",
      amountPaise,
    });
  };
  const earnings = (calculationType: string) =>
    sorted.filter(({ component: c }) => c.type === "earning" && c.calculationType === calculationType);

  // Basic first, because the later steps depend on it.
  for (const item of sorted) {
    const { type, calculationType, code } = item.component;
    if (type !== "earning" || (calculationType !== "pct_of_ctc" && calculationType !== "flat")) continue;
    const amount = calculationType === "flat" ? rupees(valueOf(item)) : percentOf(monthlyCtcPaise, valueOf(item));
    if (isBasicCode(code)) basicPaise += amount;
    add(item, amount);
  }
  for (const item of earnings("pct_of_basic")) add(item, percentOf(basicPaise, valueOf(item)));
  // The balancing allowance: whatever is left of the CTC.
  for (const item of earnings("residual")) add(item, monthlyCtcPaise > grossPaise ? monthlyCtcPaise - grossPaise : 0n);

  basicPaise = 0n;
  grossPaise = 0n;
  for (const component of components) {
    component.amountPaise = earnedPart(component.amountPaise, days);
    grossPaise += component.amountPaise;
    if (isBasicCode(component.componentCode)) basicPaise += component.amountPaise;
  }

  for (const item of sorted) {
    if (item.component.type !== "deduction") continue;
    switch (item.component.calculationType) {
      case "statutory_pf": add(item, employeePf(basicPaise, period)); break;
      case "flat": add(item, grossPaise > 0n ? rupees(valueOf(item)) : 0n); break;
      case "pct_of_basic": add(item, percentOf(basicPaise, valueOf(item))); break;
      case "pct_of_gross": add(item, percentOf(grossPaise, valueOf(item))); break;
      default: add(item, 0n);
    }
  }

  return { components, basicPaise, grossPaise, deductionsPaise };
}
