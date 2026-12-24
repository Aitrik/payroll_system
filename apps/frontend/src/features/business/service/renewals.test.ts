import assert from "node:assert/strict";
import { test } from "node:test";
import { daysUntil, renewalState } from "./renewals.ts";

test("renewals are flagged 30 days ahead and once the date has passed", () => {
  const today = "2026-12-24";
  assert.equal(daysUntil("2027-01-23", today), 30);
  assert.equal(renewalState(null, false, today), "ok");
  assert.equal(renewalState("2027-01-24", false, today), "ok");
  assert.equal(renewalState("2027-01-23", false, today), "soon");
  assert.equal(renewalState("2026-12-24", false, today), "soon");
  assert.equal(renewalState("2026-12-23", false, today), "overdue");
  assert.equal(renewalState("2027-01-01", true, today), "ok");
  assert.equal(renewalState("2026-12-23", true, today), "overdue");
});
