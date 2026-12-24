/** Pay worked out by hand, in rupees, compared with what the app calculates. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { employeePf, payFromBasicOnly, payFromStructure, type Pay, type StructureItem } from "../src/payroll/payroll-calculation.js";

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
const PF = item("PF", "deduction", "statutory_pf");

test("Basic only without PF pays exactly the Basic", () => {
  assert.deepEqual(summary(payFromBasicOnly(paise(15000), false, "202612")), { lines: { BASIC: 15000 }, gross: 15000, deductions: 0 });
});

test("Basic only with PF deducts 12% of Basic", () => {
  assert.deepEqual(summary(payFromBasicOnly(paise(20000), true, "202612")), {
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
  assert.deepEqual(summary(payFromStructure(items, paise(600000), "202612")), {
    lines: { BASIC: 25000, HRA: 10000, CONV: 1600, SPL: 13400, PF: 3000 }, gross: 50000, deductions: 3000,
  });
});

test("a fixed Basic counts as Basic for PF and HRA", () => {
  const items = [item("BASICFIX", "earning", "flat", 20000), item("HRA", "earning", "pct_of_basic", 40),
    item("SPL", "earning", "residual"), PF];
  const pay = payFromStructure(items, paise(480000), "202612");
  assert.equal(pay.basicPaise, paise(20000));
  assert.deepEqual(summary(pay), { lines: { BASICFIX: 20000, HRA: 8000, SPL: 12000, PF: 2400 }, gross: 40000, deductions: 2400 });
});
