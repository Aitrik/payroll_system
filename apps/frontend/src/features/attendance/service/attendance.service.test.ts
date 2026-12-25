import assert from "node:assert/strict";
import { test } from "node:test";
import type { Day, DayStatus } from "../schemas/attendance.schemas";
import { dayCode, describeDay, monthTotals, workedTime } from "./attendance.service";

const casual = { id: "1", name: "Casual leave", code: "CL", paid: true };
const day = (status: DayStatus, extra: Partial<Day> = {}): Day => ({
  date: "2026-11-02", status, unpaid: 0, holiday: null, checkIn: null, checkOut: null, leaveType: null, ...extra,
});

test("days are described with their leave type or holiday", () => {
  assert.equal(describeDay(day("leave", { leaveType: casual })), "Casual leave");
  assert.equal(describeDay(day("half_day", { leaveType: casual })), "Half day, Casual leave");
  assert.equal(describeDay(day("holiday", { holiday: "Diwali" })), "Holiday, Diwali");
  assert.equal(dayCode(day("leave", { leaveType: casual })), "CL");
  assert.equal(dayCode(day("absent")), "A");
});

test("half days count as half in the month's totals", () => {
  const days = [day("present"), day("half_day", { unpaid: 0.5 }), day("half_day", { leaveType: casual }), day("absent", { unpaid: 1 }), day("leave", { leaveType: casual })];
  assert.deepEqual(monthTotals(days), { present: 2, leave: 1.5, absent: 1, unpaid: 1.5 });
});

test("worked time also works past midnight", () => {
  assert.equal(workedTime({ checkIn: "09:35", checkOut: "18:00" }), "8 h 25 min");
  assert.equal(workedTime({ checkIn: "21:00", checkOut: "05:30" }), "8 h 30 min");
  assert.equal(workedTime({ checkIn: "09:00", checkOut: null }), null);
});
