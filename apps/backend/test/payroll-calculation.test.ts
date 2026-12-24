/** Pay worked out by hand, in rupees, compared with what the app calculates. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { employeePf, payFromBasicOnly, payFromStructure, type Pay, type StructureItem } from "../src/payroll/payroll-calculation.js";
import { paidDaysOf } from "../src/payroll/paid-days.js";

const paise = (rupees: number) => BigInt(Math.round(rupees * 100));
const summary = (pay: Pay) => ({
  lines: Object.fromEntries(pay.components.map((c) => [c.componentCode, Number(c.amountPaise) / 100])),
  gross: Number(pay.grossPaise) / 100,
  deductions: Number(pay.deductionsPaise) / 100,
});

const decimal = (n: number) => ({ toNumber: () => n });
const item = (code: string, type: "earning" | "deduction", calculationType: string, value = 0): StructureItem => ({
  displayOrder: 0,
  valueOverride: null,
  component: { id: 1n, name: code, code, type, calculationType, defaultValue: decimal(value) },
});
const FULL = { monthDays: 31, employedDays: 31, unpaidLeaveDays: 0, paidDays: 31 };
const paidFor = (paidDays: number) => ({ ...FULL, paidDays });
const PF = item("PF", "deduction", "statutory_pf");

test("Basic only without PF pays exactly the Basic", () => {
  assert.deepEqual(summary(payFromBasicOnly(paise(15000), false, "202612", FULL)), { lines: { BASIC: 15000 }, gross: 15000, deductions: 0 });
});

test("Basic only with PF deducts 12% of Basic", () => {
  assert.deepEqual(summary(payFromBasicOnly(paise(20000), true, "202612", FULL)), {
    lines: { BASIC: 20000, PF: 2400 }, gross: 20000, deductions: 2400,
  });
});

test("PF stops at the wage ceiling of the month", () => {
  const pf = (basic: number, period: string) => Number(employeePf(paise(basic), period)) / 100;
  assert.equal(pf(15000, "202608"), 1800);
  assert.equal(pf(40000, "202608"), 1800);
  assert.equal(pf(40000, "202609"), 1800, "the ceiling rose during September");
  assert.equal(pf(25000, "202610"), 3000);
  assert.equal(pf(40000, "202612"), 3000);
  assert.equal(pf(40000, "202701"), 3000);
});

test("a structure based on CTC, with PF", () => {
  const items = [item("BASIC", "earning", "pct_of_ctc", 50), item("HRA", "earning", "pct_of_basic", 40),
    item("CONV", "earning", "flat", 1600), item("SPL", "earning", "residual"), PF];
  assert.deepEqual(summary(payFromStructure(items, paise(600000), "202612", FULL)), {
    lines: { BASIC: 25000, HRA: 10000, CONV: 1600, SPL: 13400, PF: 3000 }, gross: 50000, deductions: 3000,
  });
});

test("a fixed Basic counts as Basic for PF and HRA", () => {
  const items = [item("BASICFIX", "earning", "flat", 20000), item("HRA", "earning", "pct_of_basic", 40),
    item("SPL", "earning", "residual"), PF];
  const pay = payFromStructure(items, paise(480000), "202612", FULL);
  assert.equal(pay.basicPaise, paise(20000));
  assert.deepEqual(summary(pay), { lines: { BASICFIX: 20000, HRA: 8000, SPL: 12000, PF: 2400 }, gross: 40000, deductions: 2400 });
});

test("paid days count from joining to leaving, less unpaid leave", () => {
  const month = (y: number, m: number) => ({ start: new Date(Date.UTC(y, m - 1, 1)), end: new Date(Date.UTC(y, m, 0)) });
  const paid = (m: ReturnType<typeof month>, joined: string, left: string | null, leave = 0) => {
    const d = paidDaysOf(m, new Date(joined), left ? new Date(left) : null, leave);
    return [d.paidDays, d.monthDays];
  };
  const dec = month(2026, 12);
  assert.deepEqual(paid(dec, "2025-04-01", null), [31, 31]);
  assert.deepEqual(paid(dec, "2026-12-01", null), [31, 31]);
  assert.deepEqual(paid(dec, "2026-12-16", null), [16, 31]);
  assert.deepEqual(paid(dec, "2026-12-31", null), [1, 31]);
  assert.deepEqual(paid(dec, "2025-04-01", "2026-12-10"), [10, 31]);
  assert.deepEqual(paid(dec, "2025-04-01", "2027-01-05"), [31, 31]);
  assert.deepEqual(paid(dec, "2026-12-11", "2026-12-20"), [10, 31]);
  assert.deepEqual(paid(dec, "2026-12-16", null, 1.5), [14.5, 31]);
  assert.deepEqual(paid(dec, "2025-04-01", null, 31), [0, 31]);
  assert.deepEqual(paid(month(2027, 2), "2025-04-01", null, 2), [26, 28]);
  assert.deepEqual(paid(month(2028, 2), "2025-04-01", null), [29, 29], "leap year");
});

test("someone who joins on 16 December earns 16 of 31 days, with PF on what was earned", () => {
  const items = [item("BASIC", "earning", "pct_of_ctc", 50), item("HRA", "earning", "pct_of_basic", 40),
    item("CONV", "earning", "flat", 1600), item("SPL", "earning", "residual"), PF, item("CLUB", "deduction", "flat", 200)];
  const pay = payFromStructure(items, paise(600000), "202612", paidFor(16));
  assert.deepEqual(summary(pay), {
    lines: { BASIC: 12903.23, HRA: 5161.29, CONV: 825.81, SPL: 6916.13, PF: 1548.39, CLUB: 200 }, gross: 25806.46, deductions: 1748.39,
  });
  assert.equal(pay.basicPaise, paise(12903.23));
});

test("the PF ceiling applies after unpaid leave, and half days count", () => {
  assert.deepEqual(summary(payFromBasicOnly(paise(62000), true, "202612", paidFor(10))), {
    lines: { BASIC: 20000, PF: 2400 }, gross: 20000, deductions: 2400,
  });
  assert.deepEqual(summary(payFromBasicOnly(paise(31000), false, "202612", paidFor(29.5))), { lines: { BASIC: 29500 }, gross: 29500, deductions: 0 });
});

test("a month with no paid days pays and deducts nothing", () => {
  const items = [item("BASIC", "earning", "pct_of_ctc", 50), item("SPL", "earning", "residual"), PF, item("CLUB", "deduction", "flat", 200)];
  assert.deepEqual(summary(payFromStructure(items, paise(600000), "202612", paidFor(0))), {
    lines: { BASIC: 0, SPL: 0, PF: 0, CLUB: 0 }, gross: 0, deductions: 0,
  });
});
