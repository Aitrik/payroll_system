import assert from "node:assert/strict";
import { test } from "node:test";
import { amountInWords } from "./amount-in-words.ts";
import { toExcelRows } from "./excel.ts";
import { formatRupees, formatRupeesShort, initials, todayIso } from "./format.ts";
import { financialYearOf, formatPeriod } from "./period.ts";

test("short amounts use Indian units", () => {
  assert.equal(formatRupeesShort(950), "₹950");
  assert.equal(formatRupeesShort(48_200), "₹48.2K");
  assert.equal(formatRupeesShort(10_00_000), "₹10L"); // the old app showed ₹1.0Cr
  assert.equal(formatRupeesShort(1_25_00_000), "₹1.25Cr");
});

test("rupees use Indian grouping and keep paise", () => {
  assert.equal(formatRupees(1234567), "₹12,34,567");
  assert.equal(formatRupees(48200.5), "₹48,200.50");
});

test("amounts in words use lakh and crore", () => {
  assert.equal(amountInWords(0), "Rupees Zero Only");
  assert.equal(amountInWords(17600), "Rupees Seventeen Thousand Six Hundred Only");
  assert.equal(amountInWords(125419.05), "Rupees One Lakh Twenty Five Thousand Four Hundred Nineteen and Five Paise Only");
  assert.equal(amountInWords(1_10_00_00_040), "Rupees One Hundred Ten Crore Forty Only");
  assert.equal(amountInWords(0.5), "Rupees Zero and Fifty Paise Only");
  assert.equal(amountInWords(-20.999), "Minus Rupees Twenty One Only");
});

test("the financial year starts in April", () => {
  assert.equal(financialYearOf("202603"), "2025-2026");
  assert.equal(financialYearOf("202604"), "2026-2027");
  assert.equal(formatPeriod("202612"), "December 2026");
  assert.equal(formatPeriod("bad"), "bad");
});

test("Excel keeps numbers and dates real, and formulas as text", () => {
  const [header, row] = toExcelRows([{ name: "=1+1", pay: 1500.5, joined: "2026-04-01", left: null }], [
    { header: "Name", value: (r) => r.name },
    { header: "Pay", value: (r) => r.pay, type: "rupees" },
    { header: "Joined", value: (r) => r.joined, type: "date" },
    { header: "Left", value: (r) => r.left, type: "date" },
  ]);
  assert.deepEqual(header.map((c) => c?.value), ["Name", "Pay", "Joined", "Left"]);
  assert.equal(row[0]?.type, String);
  assert.equal(row[1]?.value, 1500.5);
  assert.deepEqual(row[2]?.value, new Date("2026-04-01T00:00:00Z"));
  assert.equal(row[3], null);
});

test("names and dates", () => {
  assert.equal(initials("Ravi Kumar Sharma"), "RS");
  assert.equal(initials(""), "");
  assert.equal(todayIso(new Date(2026, 0, 5, 1)), "2026-01-05");
});
