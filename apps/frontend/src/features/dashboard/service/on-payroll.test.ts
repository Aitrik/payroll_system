import assert from "node:assert/strict";
import { test } from "node:test";
import type { Employee } from "@/features/employees";
import { onPayroll } from "./on-payroll";

test("someone who is leaving counts until their last working day", () => {
  const person = (status: Employee["status"], dateOfLeaving: string | null) => ({ status, dateOfLeaving }) as Employee;
  const counted = (...e: Parameters<typeof person>) => onPayroll([person(...e)], "2026-12-25").length === 1;
  assert.equal(counted("active", null), true);
  assert.equal(counted("terminated", "2026-12-31"), true);
  assert.equal(counted("terminated", "2026-12-25"), true, "today is still a working day");
  assert.equal(counted("terminated", "2026-12-24"), false);
  assert.equal(counted("terminated", null), false);
});
