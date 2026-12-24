/**
 * Works out one employee's monthly pay. No database access, so it can be tested
 * against hand-checked payslips.
 */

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

export function payFromBasicOnly(basicPaise: bigint, pfApplicable: boolean, period: string): Pay {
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

export function payFromStructure(items: StructureItem[], annualCtcPaise: bigint, period: string): Pay {
  const monthlyCtcPaise = annualCtcPaise / 12n;
  const sorted = [...items].sort((a, b) => a.displayOrder - b.displayOrder);
  const components: PayComponent[] = [];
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

  for (const item of sorted) {
    if (item.component.type !== "deduction") continue;
    switch (item.component.calculationType) {
      case "statutory_pf": add(item, employeePf(basicPaise, period)); break;
      case "flat": add(item, rupees(valueOf(item))); break;
      case "pct_of_basic": add(item, percentOf(basicPaise, valueOf(item))); break;
      case "pct_of_gross": add(item, percentOf(grossPaise, valueOf(item))); break;
      default: add(item, 0n);
    }
  }

  return { components, basicPaise, grossPaise, deductionsPaise };
}
