/** Checking in, HR's corrections and the suggestion for payroll, through the real API and database. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, dateIn } from "../src/common/time-zone.js";
import { ok, PASSWORD, signIn, startApp, type Client } from "./harness.js";

const { db, client, skipFirstPassword, createCompany } = startApp("payroll_attendance_test", async () => {
  [a, b] = await Promise.all([createCompany("a"), createCompany("b")]);
  person = client();
  await ok(signIn(person, "staff@a.example"));
});
let a: Awaited<ReturnType<typeof createCompany>>;
let b: Awaited<ReturnType<typeof createCompany>>;
let person: Client;

const today = dateIn("Asia/Kolkata", new Date());
const yesterday = addDays(today, -1);
const everyDay = { daysOff: [], alternateSaturdaysOff: false };
const mine = async () => (await ok(person("GET", `/attendance/me?from=${today}&to=${today}`))).data;
const list = async (c: Client, from: string, to = from) => (await ok(c("GET", `/attendance?from=${from}&to=${to}`))).data;
const change = (c: Client, status: string, extra = {}) =>
  c("PUT", "/attendance", { employeeIds: [a.employeeId], from: today, to: today, status, ...extra });

test("attendance is off until the company turns it on", async () => {
  assert.equal(await mine(), null);
  assert.equal(await list(a.admin, today), null);
  assert.equal((await person("POST", "/attendance/me/check-in")).status, 400);
  assert.equal((await change(a.admin, "present")).status, 400);
  assert.ok(!(await ok(person("GET", "/auth/me"))).user.permissions.includes("own.attendance"));
  for (const c of [a, b]) await ok(c.admin("PATCH", "/setup", { ...everyDay, attendanceFrom: "2025-05-10" }));
  assert.ok((await ok(person("GET", "/auth/me"))).user.permissions.includes("own.attendance"));
  // The admin has no employee record.
  assert.equal((await a.admin("POST", "/attendance/me/check-in")).status, 404);
});

test("an employee checks in once and out as often as needed, and only for themselves", async () => {
  assert.deepEqual([(await mine()).today.status, (await mine()).today.blocked], ["not_in", null]);
  assert.equal((await person("POST", "/attendance/me/check-out")).status, 409);
  const taps = await Promise.all([1, 2, 3].map(() => person("POST", "/attendance/me/check-in")));
  assert.deepEqual(taps.map((t) => t.status).sort(), [204, 409, 409]);
  assert.equal((await mine()).today.status, "present");
  await ok(person("POST", "/attendance/me/check-out"));
  await ok(person("POST", "/attendance/me/check-out"));
  const { today: now, days } = await mine();
  assert.match(now.checkIn, /^\d\d:\d\d$/);
  assert.match(days[0].checkOut, /^\d\d:\d\d$/);
  assert.equal((await person("GET", `/attendance?from=${today}&to=${today}`)).status, 403);
  assert.equal((await change(person, "present")).status, 403);

  const seen = await list(a.admin, yesterday, today);
  assert.deepEqual(seen.employees[0].days.map((d: any) => d.status), ["absent", "present"]);
  assert.equal((await a.admin("GET", "/attendance?from=2026-01-01&to=2026-03-01")).status, 400);
});

test("a night shift can still be checked out the next morning", async () => {
  const [{ id }] = await db.employee.findMany({ where: { publicId: b.employeeId }, select: { id: true } });
  const { id: companyId } = await db.company.findFirstOrThrow({ where: { name: "Company b" }, select: { id: true } });
  const night = client();
  await ok(signIn(night, "staff@b.example"));
  const key = { companyId, employeeId: id, date: new Date(yesterday) };
  await db.attendance.create({ data: { ...key, checkInAt: new Date(Date.now() - 20 * 3_600_000) } });
  assert.equal((await night("POST", "/attendance/me/check-out")).status, 409);
  await db.attendance.updateMany({ where: key, data: { checkInAt: new Date(Date.now() - 8 * 3_600_000) } });
  await ok(night("POST", "/attendance/me/check-out"));
  assert.ok((await db.attendance.findFirstOrThrow({ where: key })).checkOutAt);
});

test("HR corrects days, and who did it is kept", async () => {
  await ok(a.admin("POST", "/users", { firstName: "Hema", lastName: "R", email: "hr@a.example", password: PASSWORD, roleId: a.hrRoleId }));
  await skipFirstPassword();
  const hr = client();
  await ok(signIn(hr, "hr@a.example"));
  const { data: types } = await ok(hr("GET", "/leave-types"));
  const leave = (code: string) => types.find((t: any) => t.code === code).id;
  const day = async (date: string) => (await list(hr, date)).employees[0].days[0];

  const checkIn = (await day(today)).checkIn;
  await ok(change(hr, "half_day", { note: " Left early " }));
  let now = await day(today);
  assert.deepEqual([now.status, now.unpaid, now.note, now.changedBy, now.checkIn], ["half_day", 0.5, "Left early", "Hema R", checkIn]);
  await ok(change(hr, "auto"));
  now = await day(today);
  assert.deepEqual([now.status, now.marked, now.checkIn], ["present", false, checkIn]);

  const past = { from: "2026-02-03", to: "2026-02-03" };
  await ok(change(hr, "present", { ...past, checkIn: "09:30", checkOut: "18:05" }));
  let fixed = await day(past.from);
  assert.deepEqual([fixed.status, fixed.checkIn, fixed.checkOut], ["present", "09:30", "18:05"]);
  await ok(change(hr, "present", { ...past, checkIn: "21:00", checkOut: "05:00" }));
  await ok(change(hr, "auto", { ...past, checkIn: "10:00", checkOut: null }));
  fixed = await day(past.from);
  assert.deepEqual([fixed.status, fixed.checkIn, fixed.checkOut, fixed.marked], ["present", "10:00", null, false]);
  assert.equal((await change(hr, "present", { ...past, checkIn: null, checkOut: "18:00" })).status, 400);
  await ok(change(hr, "auto", { ...past, checkIn: null, checkOut: null }));
  assert.equal((await day(past.from)).status, "absent");
  assert.equal(await db.attendance.count({ where: { date: new Date(past.from) } }), 0);

  const tomorrow = { from: addDays(today, 1), to: addDays(today, 1) };
  assert.equal((await change(hr, "present", tomorrow)).status, 400);
  assert.equal((await change(hr, "leave", tomorrow)).status, 400);
  await ok(change(hr, "leave", { ...tomorrow, leaveTypeId: leave("CL") }));
  assert.equal((await day(tomorrow.from)).leaveType.code, "CL");
  assert.equal((await change(hr, "absent", { from: "2025-05-01", to: "2025-05-01" })).status, 400);

  // Leave that was used keeps its name, and can't quietly turn into unpaid leave.
  assert.equal((await a.admin("PUT", `/leave-types/${leave("CL")}`, { name: "Casual leave", code: "CL", paid: false })).status, 409);
  await ok(a.admin("DELETE", `/leave-types/${leave("CL")}`));
  assert.equal((await day(tomorrow.from)).leaveType.code, "CL");

  // Another company's people and leave types.
  const foreign = (await ok(b.admin("GET", "/leave-types"))).data[0].id;
  assert.equal((await change(hr, "leave", { ...tomorrow, leaveTypeId: foreign })).status, 404);
  assert.equal((await change(b.admin, "absent")).status, 404);
  assert.ok((await list(b.admin, today)).employees.every((e: any) => e.id !== a.employeeId));
  const log = await db.auditLog.findFirstOrThrow({ where: { action: "attendance.changed" }, orderBy: { id: "asc" } });
  assert.match(JSON.stringify([log.before, log.after]), /present.*half_day/s);

  // HR is an employee too, and can't correct their own day.
  const login = (await ok(a.admin("GET", "/users?pageSize=100"))).data.find((u: any) => u.email === "hr@a.example");
  const own = await ok(a.admin("POST", "/employees", { firstName: "Hema", lastName: "R", loginId: login.id, dateOfJoining: "2026-06-01" }));
  assert.equal((await change(hr, "present", { employeeIds: [a.employeeId, own.id] })).status, 403);
  await ok(change(a.admin, "present", { employeeIds: [a.employeeId, own.id] }));
});

test("a range of leave skips days off and holidays", async () => {
  await ok(a.admin("PATCH", "/setup", { daysOff: [0] }));
  await ok(a.admin("POST", "/holidays", { name: "Holi", date: "2026-03-04" }));
  // Monday 2 to Sunday 8 March 2026.
  const sick = (await ok(a.admin("GET", "/leave-types"))).data.find((t: any) => t.code === "SL").id;
  const { data } = await ok(change(a.admin, "leave", { from: "2026-03-02", to: "2026-03-08", leaveTypeId: sick }));
  assert.equal(data.days, 5);
  const { employees } = await list(a.admin, "2026-03-02", "2026-03-08");
  assert.deepEqual(employees[0].days.map((d: any) => d.status), ["leave", "leave", "holiday", "leave", "leave", "leave", "day_off"]);
  await ok(a.admin("PATCH", "/setup", everyDay));
});

test("payroll gets unpaid days as a suggestion, and nothing is cut until it is saved", async () => {
  await ok(a.admin("POST", "/salary-structure/assignments", {
    employeeId: a.employeeId, monthlyBasicRupees: 30000, pfApplicable: false, effectiveFrom: "2025-04-01",
  }));
  const days = (from: string, to: string, status: string) => ok(change(a.admin, status, { from, to }));
  await days("2026-01-01", "2026-01-31", "present");
  await days("2026-01-05", "2026-01-06", "absent");
  await days("2026-01-07", "2026-01-07", "half_day");
  const run = async (year: string, period: string) => (await ok(a.admin("POST", "/payroll/runs", { financialYear: year, period }))).data.id;
  const line = async (id: string) => (await ok(a.admin("GET", `/payroll/runs/${id}`))).data.lines[0];
  const suggested = async (id: string) => (await ok(a.admin("GET", `/payroll/runs/${id}/unpaid-leave/suggested`))).data;

  const january = await run("2025-2026", "202601");
  const before = await line(january);
  assert.deepEqual(await suggested(january), { from: "2026-01-01", to: "2026-01-31", entries: [{ lineId: before.id, days: 2.5 }] });
  assert.deepEqual(await line(january), before, "looking at the suggestion changes nothing");
  await ok(a.admin("PUT", `/payroll/runs/${january}/unpaid-leave`, { entries: (await suggested(january)).entries }));
  assert.notDeepEqual(await line(january), before);

  // Before attendance started there is nothing to say, and its first month is only partly covered.
  assert.equal(await suggested(await run("2025-2026", "202504")), null);
  assert.equal((await suggested(await run("2025-2026", "202505"))).from, "2025-05-10");
  assert.equal((await b.admin("GET", `/payroll/runs/${january}/unpaid-leave/suggested`)).status, 404);
});
