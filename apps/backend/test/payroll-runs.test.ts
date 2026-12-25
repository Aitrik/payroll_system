/** Payroll runs and payslips, through the real API and database. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { withTenant } from "../src/common/database/prisma.js";
import { ok, PASSWORD, signIn, startApp, type Client } from "./harness.js";

const { db, client, skipFirstPassword, createCompany } = startApp("payroll_runs_test", async () => {
  a = await createCompany("a");
});
let a: Awaited<ReturnType<typeof createCompany>>;

test("a locked payroll is final, and employees then see only their own payslips", async () => {
  const c = await createCompany("d");
  const second = await ok(c.admin("POST", "/employees", {
    firstName: "Other", lastName: "d", workEmail: "other@d.example", password: PASSWORD,
    dateOfJoining: "2025-04-01", annualCtcRupees: 0, basicSalaryRupees: 40000,
  }));
  await ok(c.admin("POST", "/users", { firstName: "H", lastName: "R", email: "hr@d.example", password: PASSWORD, roleId: c.hrRoleId }));
  const [hr, staff, other] = [client(), client(), client()];
  await skipFirstPassword();
  await Promise.all([ok(signIn(hr, "hr@d.example")), ok(signIn(staff, "staff@d.example")), ok(signIn(other, "other@d.example"))]);
  const own = async (who: Client) => (await ok(who("GET", "/payslips"))).data;
  await ok(c.admin("PATCH", `/employees/${second.id}`, { panNumber: "ABCDE1234F" }));

  const run = (await ok(hr("POST", "/payroll/runs", { financialYear: "2026-2027", period: "202612" }))).data;
  assert.equal((await hr("POST", "/payroll/runs", { financialYear: "2025-2026", period: "202612" })).status, 400, "wrong year");
  assert.equal((await hr("POST", "/payroll/runs", { financialYear: "2026-2027", period: "202612" })).status, 409);
  assert.deepEqual(await own(staff), [], "drafts stay hidden");

  // Only this company's admin can lock.
  const lock = `/payroll/runs/${run.id}/lock`;
  const unlock = `/payroll/runs/${run.id}/unlock`;
  for (const who of [hr, staff]) {
    assert.equal((await who("POST", lock)).status, 403);
    assert.equal((await who("POST", unlock, { reason: "mistake" })).status, 403);
  }
  assert.equal((await a.admin("POST", lock)).status, 404);
  assert.equal((await c.admin("POST", unlock, { reason: "mistake" })).status, 409, "not locked yet");
  const locked = (await ok(c.admin("POST", lock))).data;
  assert.deepEqual([locked.status, typeof locked.lockedAt], ["locked", "string"]);
  assert.equal((await c.admin("POST", lock)).status, 409);
  assert.equal((await a.admin("POST", unlock, { reason: "mistake" })).status, 404);

  // Everyone sees their own payslip and nothing about anyone else.
  const [mine] = await own(staff);
  assert.deepEqual([mine.run.period, mine.run.companyName, mine.line.employeeName], ["202612", "Company d", "Staff d"]);
  assert.ok(!JSON.stringify(mine).includes("total"), "no company totals");
  assert.deepEqual(mine.line.employee, { dateOfJoining: "2025-04-01", panNumber: null, pfNumber: null, esiNumber: null, bankName: null });
  const [theirs, ...more] = await own(other);
  assert.deepEqual([theirs.line.employeeCode, theirs.line.netSalaryRupees, more.length], [second.employeeCode, 40000, 0]);
  assert.equal(theirs.line.employee.panNumber, "ABCDE1234F", "readable on their own payslip");
  assert.deepEqual((await ok(hr("GET", `/payroll/runs/${run.id}`))).data.lines.map((l: any) => l.employee.panNumber), [null, "ABCDE1234F"]);
  assert.deepEqual([await own(c.admin), await own(hr)], [[], []], "they aren't employees");

  // Later changes to the employee don't touch it, and it can't be deleted or edited, even by faulty code.
  await ok(c.admin("PATCH", `/employees/${second.id}`, { basicSalaryRupees: 1, lastName: "Renamed" }));
  assert.deepEqual((await own(other))[0], theirs);
  assert.equal((await c.admin("DELETE", `/payroll/runs/${run.id}`)).status, 400);
  const { id, companyId } = await db.payrollRun.findUniqueOrThrow({ where: { publicId: run.id } });
  const refused = (work: Parameters<typeof withTenant<unknown>>[2], message: RegExp) => assert.rejects(withTenant(db, companyId, work), message);
  await refused((tx) => tx.payrollRun.delete({ where: { id } }), /cannot be deleted/);
  await refused((tx) => tx.payrollRun.update({ where: { id }, data: { totalNetPaise: 1n } }), /cannot be changed/);
  await refused((tx) => tx.payrollRun.update({ where: { id }, data: { status: "generated", totalNetPaise: 1n } }), /cannot be changed/);
  await refused((tx) => tx.payrollRunLine.updateMany({ data: { netSalaryPaise: 1n } }), /permission denied/);
  await refused((tx) => tx.payrollLineSalaryComponent.deleteMany(), /permission denied/);

  // Unlocking needs a reason, hides the payslips again and is recorded.
  assert.equal((await c.admin("POST", unlock, { reason: " " })).status, 400);
  await ok(c.admin("POST", unlock, { reason: "Wrong basic pay" }));
  assert.deepEqual(await own(staff), []);
  const log = await db.auditLog.findMany({ where: { companyId, entityId: run.id }, orderBy: { id: "asc" } });
  assert.deepEqual(log.map((l) => [l.action, l.after]), [["payroll.lock", null], ["payroll.unlock", { reason: "Wrong basic pay" }]]);
  assert.equal((await c.admin("DELETE", `/payroll/runs/${run.id}`)).status, 204);
  assert.equal(await db.payrollRunLine.count({ where: { companyId } }), 0);

  // A company with a locked run can still be deleted as a whole.
  const again = (await ok(c.admin("POST", "/payroll/runs", { financialYear: "2026-2027", period: "202612" }))).data;
  await ok(c.admin("POST", `/payroll/runs/${again.id}/lock`));
  await db.company.delete({ where: { id: companyId } });
});

test("payroll pays joiners, leavers and unpaid leave by the day, and drafts can be worked out again", async () => {
  const c = await createCompany("e");
  const hire = async (name: string, extra: object) => (await ok(c.admin("POST", "/employees", {
    firstName: name, lastName: "e", workEmail: `${name}@e.example`, password: PASSWORD, dateOfJoining: "2025-04-01", basicSalaryRupees: 31000, ...extra,
  }))).id;
  const joiner = await hire("Joiner", { dateOfJoining: "2026-12-16" });
  const leaver = await hire("Leaver", {});
  await hire("Gone", { status: "terminated", dateOfLeaving: "2026-11-30" });
  await hire("Undated", { status: "terminated" });
  await ok(c.admin("PATCH", `/employees/${leaver}`, { status: "terminated", dateOfLeaving: "2026-12-10" }));
  assert.equal((await c.admin("PATCH", `/employees/${joiner}`, { dateOfJoining: "2026-12-16", dateOfLeaving: "2026-12-01" })).status, 400);

  const paid = (run: any) => Object.fromEntries(run.lines.map((l: any) => [l.employeeName.split(" ")[0], [l.paidDays, l.unpaidLeaveDays, l.netSalaryRupees]]));
  let run = (await ok(c.admin("POST", "/payroll/runs", { financialYear: "2026-2027", period: "202612" }))).data;
  assert.deepEqual(paid(run), { Staff: [31, 0, 25000], Joiner: [16, 0, 16000], Leaver: [10, 0, 10000] });
  assert.equal(run.totalNetRupees, 51000);

  const leaveUrl = `/payroll/runs/${run.id}/unpaid-leave`;
  const lineOf = (name: string) => run.lines.find((l: any) => l.employeeName.startsWith(name)).id;
  const stale = lineOf("Joiner");
  for (const days of [-1, 0.3, 32, 17]) {
    assert.equal((await c.admin("PUT", leaveUrl, { entries: [{ lineId: stale, days }] })).status, 400, `${days} days`);
  }
  const staff = client();
  await ok(signIn(staff, "staff@e.example"));
  assert.equal((await staff("PUT", leaveUrl, { entries: [{ lineId: stale, days: 1 }] })).status, 403);
  assert.equal((await a.admin("PUT", leaveUrl, { entries: [{ lineId: stale, days: 1 }] })).status, 404);
  assert.equal((await a.admin("POST", `/payroll/runs/${run.id}/recalculate`)).status, 404);

  const before = run.id;
  run = (await ok(c.admin("PUT", leaveUrl, { entries: [{ lineId: stale, days: 1.5 }, { lineId: lineOf("Leaver"), days: 10 }] }))).data;
  assert.equal(run.id, before, "its address stays the same");
  assert.deepEqual(paid(run), { Staff: [31, 0, 25000], Joiner: [14.5, 1.5, 14500], Leaver: [0, 10, 0] });
  assert.equal((await c.admin("PUT", leaveUrl, { entries: [{ lineId: stale, days: 1 }] })).status, 409, "from an old copy of the page");

  // Working it out again picks up changes and keeps the leave; so does deleting the draft and running the month again.
  await ok(c.admin("PUT", leaveUrl, { entries: [{ lineId: lineOf("Leaver"), days: 0 }] }));
  await ok(c.admin("PATCH", `/employees/${joiner}`, { basicSalaryRupees: 62000 }));
  run = (await ok(c.admin("POST", `/payroll/runs/${before}/recalculate`))).data;
  assert.deepEqual(paid(run), { Staff: [31, 0, 25000], Joiner: [14.5, 1.5, 29000], Leaver: [10, 0, 10000] });
  await c.admin("DELETE", `/payroll/runs/${before}`);
  run = (await ok(c.admin("POST", "/payroll/runs", { financialYear: "2026-2027", period: "202612" }))).data;
  assert.equal(paid(run).Joiner[2], 29000);
  const january = (await ok(c.admin("POST", "/payroll/runs", { financialYear: "2026-2027", period: "202701" }))).data;
  assert.deepEqual(paid(january), { Staff: [31, 0, 25000], Joiner: [31, 0, 62000] }, "leave belongs to its own month");

  await ok(c.admin("POST", `/payroll/runs/${run.id}/lock`));
  assert.equal((await c.admin("POST", `/payroll/runs/${run.id}/recalculate`)).status, 409);
  assert.equal((await c.admin("PUT", `/payroll/runs/${run.id}/unpaid-leave`, { entries: [{ lineId: lineOf("Joiner"), days: 0 }] })).status, 409);
  assert.equal(paid((await ok(c.admin("GET", `/payroll/runs/${run.id}`))).data).Joiner[1], 1.5);
});

test("one-off items, ESI, professional tax and TDS go through a payroll run", async () => {
  const g = await createCompany("g");
  const settings = await ok(g.admin("GET", "/payroll/settings"));
  assert.deepEqual([settings.isSet, settings.esiEnabled, settings.tdsEnabled, settings.professionalTaxState], [false, false, false, null]);
  const on = { esiEnabled: true, tdsEnabled: true, professionalTaxState: "WB" };
  const staff = client();
  await ok(signIn(staff, "staff@g.example"));
  assert.equal((await staff("GET", "/payroll/settings")).status, 403);
  assert.equal((await g.admin("PUT", "/payroll/settings", { ...on, professionalTaxState: "XX" })).status, 400);
  const hire = async (name: string, basicSalaryRupees: number, extra = {}) => (await ok(g.admin("POST", "/employees", {
    firstName: name, lastName: "g", workEmail: `${name}@g.example`, password: PASSWORD, dateOfJoining: "2026-10-01", basicSalaryRupees, ...extra,
  }))).id;
  await hire("Low", 20500);
  const high = await hire("High", 300000, { panNumber: "ABCDE1234F" });
  await ok(g.admin("POST", "/work-locations", { name: "Remote", state: "NONE" }));
  await hire("Nopan", 300000, { workLocation: "remote" });

  const lineOf = (run: any, name: string) => run.lines.find((l: any) => l.employeeName.startsWith(name));
  const parts = (run: any, name: string) => Object.fromEntries(
    lineOf(run, name).salaryComponents.filter((c: any) => c.componentType === "deduction").map((c: any) => [c.componentCode, c.amountRupees]));
  const run = async (period: string) => (await ok(g.admin("POST", "/payroll/runs", { financialYear: "2026-2027", period }))).data;

  const off = await run("202609").catch(() => null);
  assert.ok(off && off.lines.every((l: any) => l.deductionsRupees === 0), "nothing is deducted until an admin turns it on");
  await ok(g.admin("PUT", "/payroll/settings", on));
  assert.equal((await ok(a.admin("GET", "/payroll/settings"))).esiEnabled, false, "other companies keep their own settings");

  // Joined in October at 3 lakh a month: 18 lakh this year. Tax on 17.25 lakh is 1,45,000 plus 4% = 1,50,800, over six months.
  const october = await run("202610");
  assert.deepEqual(parts(october, "Low"), { ESI: 154, PT: 100 });
  assert.deepEqual(parts(october, "High"), { PT: 208, TDS: 25133 });
  assert.deepEqual(parts(october, "Nopan"), { TDS: 60000 }, "20%, and no professional tax where they work");
  assert.equal(lineOf(october, "High").taxCheck, false);

  // After a raise ESI continues until March, and TDS counts what October deducted: (1,50,800 - 25,133) / 5.
  await ok(g.admin("PATCH", `/employees/${(await ok(g.admin("GET", "/employees?search=Low"))).data[0].id}`, { basicSalaryRupees: 24000 }));
  let november = await run("202611");
  assert.deepEqual(parts(november, "Low"), { ESI: 180, PT: 100 });
  assert.deepEqual(parts(november, "High"), { PT: 208, TDS: 25133 });

  const url = `/payroll/runs/${november.id}/adjustments`;
  const entry = (name: string, kind: string, amountRupees: number, label?: string) => ({ lineId: lineOf(november, name).id, kind, amountRupees, label });
  const save = (who: Client, entries: object[], basedOn = november.generatedAt) => who("PUT", url, { basedOn, entries });
  assert.equal((await save(staff, [])).status, 403);
  assert.equal((await save(a.admin, [])).status, 404);
  for (const bad of [entry("Low", "bonus", 0), entry("Low", "bonus", -5), entry("Low", "gift", 5)]) assert.equal((await save(g.admin, [bad])).status, 400);
  const tooMuch = await save(g.admin, [entry("Low", "fine", 90000)]);
  assert.equal(tooMuch.status, 400);
  assert.match(tooMuch.json.error.message, /more than their pay/);
  assert.equal((await ok(g.admin("GET", `/payroll/runs/${november.id}`))).data.adjustments.length, 0, "a refused change leaves nothing behind");

  const stale = november.generatedAt;
  const bonus = [entry("Low", "bonus", 5000, "Diwali"), entry("Low", "advance_recovery", 1000)];
  november = (await ok(save(g.admin, bonus))).data;
  assert.deepEqual(parts(november, "Low"), { ESI: 180, PT: 100, ADJ_ADVANCE_RECOVERY: 1000 });
  assert.equal(lineOf(november, "Low").grossSalaryRupees, 29000);
  assert.ok(lineOf(november, "Low").salaryComponents.some((c: any) => c.componentName === "Bonus (Diwali)" && c.amountRupees === 5000));
  assert.equal((await save(g.admin, [], stale)).status, 409, "an old copy of the page can't wipe newer items");
  november = (await ok(g.admin("POST", `/payroll/runs/${november.id}/recalculate`))).data;
  assert.equal(november.adjustments.length, 2, "kept when worked out again");
  assert.equal((await run("202612")).adjustments.length, 0, "only for its own month");

  const tax = `/payroll/tax/${high}/2026-2027`;
  assert.equal((await staff("GET", tax)).status, 403);
  assert.equal((await a.admin("GET", tax)).status, 404);
  assert.equal((await g.admin("GET", `/payroll/tax/${high}/2026-2028`)).status, 400);
  await ok(g.admin("PUT", tax, { method: "fixed", fixedMonthlyRupees: 12345, earlierIncomeRupees: 0, earlierTdsRupees: 0 }));
  november = (await ok(g.admin("POST", `/payroll/runs/${november.id}/recalculate`))).data;
  assert.equal(parts(november, "High").TDS, 12345);
  // 6 lakh earned elsewhere with 50,000 deducted: 24 lakh in all, taxable 23.25 lakh, tax 2,81,250 plus 4% = 2,92,500.
  await ok(g.admin("PUT", tax, { method: "automatic", fixedMonthlyRupees: 0, earlierIncomeRupees: 600000, earlierTdsRupees: 50000 }));
  november = (await ok(g.admin("POST", `/payroll/runs/${november.id}/recalculate`))).data;
  assert.equal(parts(november, "High").TDS, 43473, "(2,92,500 - 50,000 - 25,133) / 5");
});
