/** ESI, professional tax and income tax worked out by hand, compared with what the app calculates. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { employeeEsi, esiPeriodStart } from "../src/payroll/deductions/esi.js";
import { annualTax, monthlyTds } from "../src/payroll/deductions/income-tax.js";
import { professionalTax } from "../src/payroll/deductions/professional-tax.js";
import { payFromBasicOnly } from "../src/payroll/payroll-calculation.js";
import { completePayslip, type PayslipInput } from "../src/payroll/payslip-calculation.js";
import { maskPrivate, sealPrivate, unsealPrivate } from "../src/employees/private-fields.js";

const paise = (rupees: number) => BigInt(Math.round(rupees * 100));

test("ESI is 0.75% rounded up, for people within the wage limit", () => {
  const esi = (full: number, wages = full, paidDays = 31, coveredEarlier = false) => {
    const amount = employeeEsi({ fullWagesPaise: paise(full), wagesPaise: paise(wages), paidDays, coveredEarlier });
    return amount === null ? null : Number(amount) / 100;
  };
  assert.equal(esi(20000), 150);
  assert.equal(esi(18000), 135);
  assert.equal(esi(21000), 158, "157.50 rounds up");
  assert.equal(esi(21000.01), null);
  assert.equal(esi(30000, 15000, 15), null, "a part month doesn't bring someone in");
  assert.equal(esi(25000, 25000, 31, true), 188, "covered until the period ends");
  assert.equal(esi(20000, 24000), 180, "overtime is charged but doesn't push someone out");
  assert.equal(esi(5000), 0, "161 rupees a day is exempt");
  assert.equal(esi(20000, 0, 0), null);
  assert.deepEqual(["202604", "202609", "202610", "202612", "202701", "202703"].map(esiPeriodStart),
    ["202604", "202604", "202610", "202610", "202610", "202610"]);
});

test("professional tax follows each state's slabs", () => {
  const someone = { gender: "male" as const, dateOfBirth: null };
  const pt = (state: string | null, pay: number, period = "202612", person: Parameters<typeof professionalTax>[3] = someone) =>
    Number(professionalTax(state, period, paise(pay), person)) / 100;
  assert.deepEqual([20000, 20001, 30000, 30001, 50001, 100000, 100001].map((p) => pt("WB", p)), [0, 100, 100, 140, 170, 170, 208]);
  assert.deepEqual([10000, 10001, 15001, 25001, 40001].map((p) => pt("WB", p, "202609")), [0, 110, 130, 150, 200], "before October 2026");
  assert.deepEqual([7500, 7501, 10001].map((p) => pt("MH", p)), [0, 175, 200]);
  assert.deepEqual([10000, 10001].map((p) => pt("MH", p, "202702")), [175, 300], "more in February");
  const woman = { gender: "female" as const, dateOfBirth: null };
  assert.deepEqual([25000, 25001].map((p) => pt("MH", p, "202612", woman)), [0, 200]);
  assert.deepEqual([24999, 25000].map((p) => pt("KA", p)), [0, 200]);
  assert.equal(pt("KA", 25000, "202702"), 300);
  assert.deepEqual([15000, 15001, 20001].map((p) => pt("TG", p)), [0, 150, 200]);
  assert.deepEqual([12000, 12001].map((p) => pt("GJ", p)), [0, 200]);
  assert.deepEqual([15001, 25000].map((p) => pt("AS", p)), [180, 208]);
  assert.equal(pt("KA", 50000, "202612", { gender: "male", dateOfBirth: new Date("1966-11-30") }), 0, "60 already");
  assert.equal(pt("KA", 50000, "202612", { gender: "male", dateOfBirth: new Date("1966-12-02") }), 200, "not 60 yet");
  for (const none of [null, "NONE", "XX"]) assert.equal(pt(none, 50000), 0);
});

test("yearly income tax under the new regime", () => {
  assert.equal(annualTax(1_275_000), 0, "12 lakh after the standard deduction");
  assert.equal(annualTax(1_285_000), 10_400, "10,000 above the limit costs 10,000 plus cess");
  assert.equal(annualTax(1_590_000), 111_540, "taxable 15.15 lakh: 1,07,250 plus 4%");
  assert.equal(annualTax(1_675_000), 124_800, "taxable 16 lakh: 1,20,000 plus 4%");
  assert.equal(annualTax(2_475_000), 312_000, "taxable 24 lakh: 3,00,000 plus 4%");
  assert.equal(annualTax(5_075_000), 1_123_200, "taxable 50 lakh: 10,80,000 plus 4%, no surcharge");
  assert.equal(annualTax(5_085_000), 1_133_600, "just above 50 lakh, the extra is at most the extra income");
  assert.equal(annualTax(6_075_000), 1_578_720, "taxable 60 lakh: 13,80,000 with 10% surcharge, plus 4%");
  assert.equal(annualTax(0), 0);
});

test("monthly income tax spreads what is still due over the months left", () => {
  const base = { earlierIncome: 0, earlierTds: 0, thisMonth: 132_500, laterMonths: Array(11).fill(132_500), hasPan: true };
  assert.equal(monthlyTds(base), 9295, "15.9 lakh a year: 1,11,540 over 12 months");
  // The worked example of six months in: (1,11,540 - 48,750) / 6.
  assert.equal(monthlyTds({ ...base, earlierIncome: 795_000, earlierTds: 48_750, laterMonths: Array(5).fill(132_500) }), 10_465);
  assert.equal(monthlyTds({ ...base, hasPan: false }), 26_500, "20% without a PAN");
  assert.equal(monthlyTds({ ...base, thisMonth: 50_000, laterMonths: Array(11).fill(50_000), hasPan: false }), 0, "no PAN, but no tax either");
  assert.equal(monthlyTds({ ...base, earlierTds: 500_000 }), 0, "never negative");
  assert.equal(monthlyTds({ ...base, thisMonth: 0 }), 0);
  assert.equal(monthlyTds({ ...base, earlierIncome: 1_457_500, earlierTds: 100_000, laterMonths: [] }), 11_540, "the rest in the last month");
});

const input = (extra: Partial<PayslipInput>, monthly = 20000): PayslipInput => ({
  pay: payFromBasicOnly(paise(monthly), true, "202612", { monthDays: 31, employedDays: 31, unpaidLeaveDays: 0, paidDays: 31 }),
  fullGrossPaise: paise(monthly), paidDays: 31, period: "202612", adjustments: [], esi: null, professionalTax: null, tds: null, ...extra,
});
const lines = (i: PayslipInput) => {
  const slip = completePayslip(i);
  return {
    ...Object.fromEntries(slip.components.map((c) => [c.componentCode, Number(c.amountPaise) / 100])),
    gross: Number(slip.grossPaise) / 100, deductions: Number(slip.deductionsPaise) / 100, taxable: Number(slip.taxablePaise) / 100,
  };
};
const one = (kind: PayslipInput["adjustments"][number]["kind"], rupees: number) => ({ kind, label: null, amountPaise: paise(rupees) });

test("one-off items count for the right deductions", () => {
  const all = {
    esi: { coveredEarlier: false }, professionalTax: { state: "WB", gender: null, dateOfBirth: null },
    adjustments: [one("bonus", 5000), one("overtime", 2000), one("reimbursement", 900), one("advance_paid", 3000), one("fine", 100)],
  };
  assert.deepEqual(lines(input(all)), {
    BASIC: 20000, PF: 2400, ADJ_BONUS: 5000, ADJ_OVERTIME: 2000, ADJ_REIMBURSEMENT: 900, ADJ_ADVANCE_PAID: 3000,
    ESI: 165, PT: 100, ADJ_FINE: 100, gross: 30900, deductions: 2765, taxable: 27000,
  }, "ESI on 22,000; professional tax on 27,000; PF only on Basic");
  assert.deepEqual(lines(input({})), { BASIC: 20000, PF: 2400, gross: 20000, deductions: 2400, taxable: 20000 }, "nothing is on by default");
  assert.equal(lines(input({ tds: { method: "fixed", amountPaise: paise(1234) } })).deductions, 3634);
});

test("a company's own ESI, PT or TDS component is never deducted twice", () => {
  const i = input({ esi: { coveredEarlier: false }, professionalTax: { state: "WB", gender: null, dateOfBirth: null }, tds: { method: "fixed", amountPaise: 100n } });
  for (const code of ["ESI", "PT", "TDS"]) {
    i.pay.components.push({ componentId: 1n, componentName: code, componentCode: code, componentType: "deduction", amountPaise: paise(10) });
  }
  assert.equal(completePayslip(i).components.length, i.pay.components.length);
});

test("identity numbers are unreadable once sealed and come back whole", () => {
  const key = Buffer.alloc(32, 7);
  const person = { firstName: "Asha", panNumber: "ABCDE1234F", pfNumber: "WB/123", esiNumber: null };
  const sealed = sealPrivate(person, key);
  assert.ok(!JSON.stringify(sealed).includes("ABCDE1234F") && !JSON.stringify(sealed).includes("WB/123"));
  assert.notEqual(sealed.panNumber, sealPrivate(person, key).panNumber, "the same PAN never looks the same twice");
  assert.deepEqual(unsealPrivate(sealed, key), person);
  assert.deepEqual(sealPrivate(sealed, key), sealed, "sealing twice changes nothing");
  assert.equal(maskPrivate(person).panNumber, "••••••234F");
  assert.throws(() => unsealPrivate(sealed, Buffer.alloc(32, 8)));
});
