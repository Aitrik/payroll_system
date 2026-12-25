import assert from "node:assert/strict";
import { test } from "node:test";
import { daysUntil, projectDue, renewalState } from "./renewals.ts";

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

test("a finished project is never late", () => {
  const today = "2026-12-25";
  assert.equal(projectDue({ status: "active", dueDate: "2026-12-24" }, today), "overdue");
  assert.equal(projectDue({ status: "on_hold", dueDate: "2026-12-25" }, today), "soon");
  assert.equal(projectDue({ status: "completed", dueDate: "2026-12-24" }, today), "ok");
  assert.equal(projectDue({ status: "active", dueDate: null }, today), "ok");
});
