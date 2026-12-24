/** Professional tax by state, for states that charge it on each month's pay. No database access. */

interface Slab {
  /** Applies to monthly pay above this, in rupees. */
  above: number;
  tax: number;
}
interface Schedule {
  fromPeriod: string;
  slabs: Slab[];
  womenSlabs?: Slab[];
  /** A different amount in one calendar month, for people in the top slab. */
  topSlabIn?: { month: string; tax: number };
}
interface State {
  code: string;
  name: string;
  /** Nobody of this age or older pays. */
  exemptFromAge?: number;
  /** Newest first. */
  schedules: Schedule[];
}

const slab = (above: number, tax: number): Slab => ({ above, tax });
const TELANGANA = [slab(15_000, 150), slab(20_000, 200)];

/** Checked December 2026 against payroll guides, not the state notifications. Highest slab last. */
const STATES: State[] = [
  { code: "AP", name: "Andhra Pradesh", schedules: [{ fromPeriod: "000000", slabs: TELANGANA }] },
  { code: "AS", name: "Assam", schedules: [{ fromPeriod: "202504", slabs: [slab(15_000, 180), slab(24_999.99, 208)] }] },
  { code: "GJ", name: "Gujarat", schedules: [{ fromPeriod: "000000", slabs: [slab(12_000, 200)] }] },
  {
    code: "KA", name: "Karnataka", exemptFromAge: 60,
    schedules: [{ fromPeriod: "000000", slabs: [slab(24_999.99, 200)], topSlabIn: { month: "02", tax: 300 } }],
  },
  {
    code: "MH", name: "Maharashtra", exemptFromAge: 65,
    schedules: [{
      fromPeriod: "000000", slabs: [slab(7_500, 175), slab(10_000, 200)], womenSlabs: [slab(25_000, 200)],
      topSlabIn: { month: "02", tax: 300 },
    }],
  },
  { code: "TG", name: "Telangana", schedules: [{ fromPeriod: "000000", slabs: TELANGANA }] },
  {
    code: "WB", name: "West Bengal",
    schedules: [
      { fromPeriod: "202610", slabs: [slab(20_000, 100), slab(30_000, 140), slab(50_000, 170), slab(100_000, 208)] },
      { fromPeriod: "000000", slabs: [slab(10_000, 110), slab(15_000, 130), slab(25_000, 150), slab(40_000, 200)] },
    ],
  },
];

export const PROFESSIONAL_TAX_STATES = STATES.map(({ code, name }) => ({ code, name }));
export const isProfessionalTaxState = (code: string) => STATES.some((s) => s.code === code);
/** For people who work where there is no professional tax. */
export const NO_PROFESSIONAL_TAX = "NONE";

interface Person {
  gender: "male" | "female" | "other" | null;
  dateOfBirth: Date | null;
}

export function professionalTax(stateCode: string | null, period: string, payPaise: bigint, person: Person): bigint {
  const state = STATES.find((s) => s.code === stateCode);
  const schedule = state?.schedules.find((s) => period >= s.fromPeriod);
  if (!state || !schedule || payPaise <= 0n) return 0n;

  if (state.exemptFromAge && person.dateOfBirth) {
    const birthday = new Date(person.dateOfBirth);
    birthday.setUTCFullYear(birthday.getUTCFullYear() + state.exemptFromAge);
    if (birthday <= new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(4)) - 1, 1))) return 0n;
  }
  const slabs = person.gender === "female" && schedule.womenSlabs ? schedule.womenSlabs : schedule.slabs;
  const pay = Number(payPaise) / 100;
  const found = slabs.findLast((s) => pay > s.above);
  if (!found) return 0n;
  const special = schedule.topSlabIn;
  const tax = special && special.month === period.slice(4) && found === slabs.at(-1) ? special.tax : found.tax;
  return BigInt(tax) * 100n;
}
