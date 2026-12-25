import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, dateIn, momentOf, timeIn } from "../src/common/time-zone.js";
import { dayOf, isDayOff, unpaidDays, type DayRecord, type WorkCalendar } from "../src/attendance/attendance-days.js";

// November 2026: the 1st is a Sunday.
const calendar: WorkCalendar = {
  today: "2026-11-18", attendanceFrom: "2026-11-01", daysOff: [0], alternateSaturdaysOff: true, holidays: new Map([["2026-11-09", "Diwali"]]),
};
const person = { joined: "2026-01-01", left: null };
const checkedIn: DayRecord = { mark: null, checkedIn: true, leavePaid: null };
const marked = (mark: DayRecord["mark"], leavePaid: boolean | null = null): DayRecord => ({ mark, checkedIn: false, leavePaid });
const status = (date: string, record?: DayRecord, who: { joined: string; left: string | null } = person) => dayOf(date, who, record, calendar).status;

test("days off are the chosen weekdays, and the 2nd and 4th Saturday if the company wants", () => {
  assert.equal(isDayOff("2026-11-15", calendar), true);
  assert.deepEqual(["2026-11-07", "2026-11-14", "2026-11-21", "2026-11-28"].map((d) => isDayOff(d, calendar)), [false, true, false, true]);
  assert.equal(isDayOff("2026-11-14", { ...calendar, alternateSaturdaysOff: false }), false);
});

test("each day gets the right status", () => {
  assert.equal(status("2026-11-17", checkedIn), "present");
  assert.equal(status("2026-11-17"), "absent");
  assert.equal(status("2026-11-18"), "not_in");
  assert.equal(status("2026-11-19"), "upcoming");
  assert.equal(status("2026-11-15"), "day_off");
  assert.equal(status("2026-11-09"), "holiday");
  assert.equal(status("2026-11-09", checkedIn), "present");
  assert.equal(status("2026-10-30"), "not_tracked");
  assert.equal(status("2026-11-17", { ...checkedIn, mark: "absent" }), "absent");
  assert.equal(status("2026-11-17", undefined, { joined: "2026-11-18", left: null }), "not_employed");
  assert.equal(status("2026-11-17", undefined, { joined: "2026-01-01", left: "2026-11-16" }), "not_employed");
});

test("only absences and unpaid leave count as unpaid", () => {
  const unpaid = (record?: DayRecord) => dayOf("2026-11-17", person, record, calendar).unpaid;
  assert.deepEqual(
    [unpaid(), unpaid(checkedIn), unpaid(marked("half_day")), unpaid(marked("half_day", true)), unpaid(marked("leave", true)), unpaid(marked("leave", false))],
    [1, 0, 0.5, 0, 0, 1],
  );
});

test("someone who earned nothing all month isn't paid for the days off either", () => {
  const over = { ...calendar, today: "2026-12-05" };
  const dates = Array.from({ length: 30 }, (_, i) => addDays("2026-11-01", i));
  const month = (records: Record<string, DayRecord>, cal = over) => unpaidDays(dates.map((d) => dayOf(d, person, records[d], cal)));
  // 30 days, less 5 Sundays, 2 Saturdays and a holiday.
  assert.equal(month({ "2026-11-02": checkedIn }), 21);
  assert.equal(month({}), 30);
  // Still running: only the days that have passed.
  assert.equal(month({}, calendar), 12);
  // Paid leave the whole month is a paid month.
  assert.equal(month(Object.fromEntries(dates.map((d) => [d, marked("leave", true)]))), 0);
});

test("dates and times follow the company's time zone", () => {
  const at = new Date("2026-11-17T20:15:00Z");
  assert.equal(dateIn("Asia/Kolkata", at), "2026-11-18");
  assert.equal(timeIn("Asia/Kolkata", at), "01:45");
  assert.equal(momentOf("Asia/Kolkata", "2026-11-18", "01:45").toISOString(), at.toISOString());
  // Clocks went forward that night.
  assert.equal(momentOf("America/New_York", "2026-03-08", "09:00").toISOString(), "2026-03-08T13:00:00.000Z");
});
