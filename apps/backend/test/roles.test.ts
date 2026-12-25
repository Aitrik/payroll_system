/** Roles, HR as employees, and the company's lists, through the real API and database. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { PERMISSIONS } from "@payroll/shared";
import { ok, PASSWORD, signIn, startApp, type Client } from "./harness.js";

const { db, client, skipFirstPassword, roleId, createCompany } = startApp("payroll_roles_test", async () => {
  [a, b] = await Promise.all([createCompany("a"), createCompany("b")]);
});
let a: Awaited<ReturnType<typeof createCompany>>;
let b: Awaited<ReturnType<typeof createCompany>>;

/** Adds a login with a role of its own, and signs in with it. */
async function staff(key: string, permissions: string[]): Promise<Client> {
  const role = (await ok(a.admin("POST", "/roles", { name: `Role ${key}`, permissions }))).data;
  const email = `${key.toLowerCase()}@a.example`;
  await ok(a.admin("POST", "/users", { firstName: key, lastName: "S", email, password: PASSWORD, roleId: role.id }));
  // Only this login: changing all of them while others sign in can end in a deadlock.
  await db.user.updateMany({ where: { email }, data: { mustChangePassword: false } });
  const c = client();
  await ok(signIn(c, email));
  return c;
}
const newEmployee = (name: string, extra = {}) => ({
  firstName: name, lastName: "Test", workEmail: `${name.toLowerCase()}@a.example`, password: PASSWORD, dateOfJoining: "2025-04-01", ...extra,
});

test("a company starts with three roles, and only the custom one can change", async () => {
  const { data } = await ok(a.admin("GET", "/roles"));
  assert.deepEqual(data.map((r: any) => [r.name, r.kind, r.userCount]), [["Company admin", "admin", 1], ["HR", "custom", 0], ["Employee", "employee", 1]]);
  const valid = { name: "Boss", permissions: ["employees.view"] };
  for (const { id } of [data[0], data[2]]) {
    assert.equal((await a.admin("PUT", `/roles/${id}`, valid)).status, 400);
    assert.equal((await a.admin("DELETE", `/roles/${id}`)).status, 400);
  }
  assert.equal((await a.admin("PUT", `/roles/${b.hrRoleId}`, valid)).status, 404);
  assert.equal((await a.admin("DELETE", `/roles/${b.hrRoleId}`)).status, 404);
  assert.equal((await a.admin("POST", "/roles", { name: "hr", permissions: ["employees.view"] })).status, 409);
  assert.equal((await a.admin("POST", "/roles", { name: "Empty", permissions: [] })).status, 400);
  for (const permission of ["access.manage", "own.payslips", "everything"]) {
    assert.equal((await a.admin("POST", "/roles", { name: "Too much", permissions: [permission] })).status, 400);
  }
});

test("each permission opens its own routes and nothing else", async () => {
  const run = (await ok(a.admin("POST", "/payroll/runs", { financialYear: "2026-2027", period: "202611" }))).data;
  const e = a.employeeId;
  // For each route, the permissions that open it. Empty means only admins.
  const routes: [method: string, path: string, opensWith: string[], body?: unknown][] = [
    ["GET", "/employees", ["employees.view"]],
    ["GET", `/employees/${e}`, ["employees.view"]],
    ["GET", "/employees/names", ["employees.view", "business.manage"]],
    ["POST", "/employees", ["employees.manage"], {}],
    ["PATCH", `/employees/${e}`, ["employees.manage"], { firstName: "" }],
    ["GET", `/employees/${e}/login`, ["employees.view"]],
    ["POST", `/employees/${e}/login/reset-password`, ["logins.manage"], {}],
    ["PUT", `/employees/${e}/login/active`, ["logins.manage"], {}],
    ["GET", "/salary-structure/structures", ["salaries.view"]],
    ["GET", "/salary-structure/components", ["salaries.view"]],
    ["POST", "/salary-structure/components", ["salaries.manage"], {}],
    ["POST", "/salary-structure/structures", ["salaries.manage"], {}],
    ["POST", "/salary-structure/assignments", ["salaries.manage"], {}],
    ["GET", `/payroll/tax/${e}/2026-2027`, ["salaries.view"]],
    ["PUT", `/payroll/tax/${e}/2026-2027`, ["salaries.manage"], {}],
    ["GET", "/payroll/runs", ["payroll.prepare", "payroll.confirm"]],
    ["GET", `/payroll/runs/${run.id}`, ["payroll.prepare", "payroll.confirm"]],
    ["POST", "/payroll/runs", ["payroll.prepare"], {}],
    ["PUT", `/payroll/runs/${run.id}/unpaid-leave`, ["payroll.prepare"], {}],
    ["PUT", `/payroll/runs/${run.id}/adjustments`, ["payroll.prepare"], {}],
    ["GET", `/payroll/runs/${run.id}/unpaid-leave/suggested`, ["payroll.prepare"]],
    ["PUT", "/payroll/settings", ["settings.manage"], {}],
    ["GET", "/payroll/settings", ["settings.manage", "masters.manage", "payroll.prepare", "payroll.confirm"]],
    ["GET", "/attendance?from=2026-12-01&to=2026-12-01", ["attendance.view"]],
    ["PUT", "/attendance", ["attendance.manage"], {}],
    ["GET", "/clients", ["business.view"]],
    ["POST", "/clients", ["business.manage"], {}],
    ["GET", "/departments", [...PERMISSIONS]],
    ["POST", "/departments", ["masters.manage"], {}],
    ["GET", "/designations", [...PERMISSIONS]],
    ["POST", "/designations", ["masters.manage"], {}],
    ["POST", "/work-locations", ["masters.manage"], {}],
    ["POST", "/holidays", ["masters.manage"], {}],
    ["POST", "/holidays/many", ["masters.manage"], {}],
    ["POST", "/leave-types", ["masters.manage"], {}],
    ["GET", "/setup", [...PERMISSIONS]],
    ["PATCH", "/setup", ["masters.manage"], { daysOff: "x" }],
    ["PUT", "/company/address", ["settings.manage"], { address: 5 }],
    ["GET", "/users", []],
    ["GET", "/roles", []],
    ["POST", "/roles", [], {}],
  ];
  // Each of these also gives what it can't work without.
  const included: Record<string, string[]> = {
    "employees.manage": ["employees.view"], "logins.manage": ["employees.view"], "salaries.view": ["employees.view"],
    "salaries.manage": ["salaries.view", "employees.view"], "attendance.manage": ["attendance.view"], "business.manage": ["business.view"],
  };
  await Promise.all(PERMISSIONS.map(async (permission) => {
    const c = await staff(permission.replace(".", "-"), [permission]);
    const has = [permission, ...(included[permission] ?? [])];
    const { user } = await ok(c("GET", "/auth/me"));
    assert.deepEqual([...user.permissions].sort(), [...has].sort());
    for (const [method, path, opensWith, body] of routes) {
      const { status } = await c(method, path, body);
      const allowed = opensWith.some((p) => has.includes(p));
      assert.equal(status !== 403, allowed, `${permission}: ${method} ${path} gave ${status}`);
    }
    if (permission !== "payroll.confirm") assert.equal((await c("POST", `/payroll/runs/${run.id}/lock`)).status, 403);
  }));
  await ok(a.admin("DELETE", `/payroll/runs/${run.id}`));
});

test("salaries and private numbers are left out for people who may not see them", async () => {
  await ok(a.admin("PATCH", `/employees/${a.employeeId}`, { panNumber: "ABCDE1234F" }));
  const viewer = await staff("viewer", ["employees.view"]);
  const seen = await ok(viewer("GET", `/employees/${a.employeeId}`));
  assert.deepEqual([seen.basicSalaryRupees, seen.annualCtcRupees], [null, null]);
  assert.notEqual(seen.panNumber, "ABCDE1234F");
  assert.match(seen.panNumber, /234F$/);
  const listed = (await ok(viewer("GET", "/employees?sortField=salary&sortOrder=desc"))).data;
  assert.ok(listed.every((e: any) => e.basicSalaryRupees === null));
  assert.deepEqual(listed.map((e: any) => e.employeeCode), listed.map((e: any) => e.employeeCode).sort().reverse());
  assert.doesNotMatch(JSON.stringify(await ok(viewer("GET", "/employees/names"))), /salary|pan|email/i);

  const recruiter = await staff("recruiter", ["employees.manage"]);
  assert.equal((await recruiter("POST", "/employees", newEmployee("Rich", { basicSalaryRupees: 90000 }))).status, 403);
  assert.equal((await recruiter("PATCH", `/employees/${a.employeeId}`, { basicSalaryRupees: 90000 })).status, 403);
  await ok(recruiter("PATCH", `/employees/${a.employeeId}`, { bankName: "SBI" }));
  assert.equal((await ok(a.admin("GET", `/employees/${a.employeeId}`))).basicSalaryRupees, 25000);
  await ok(a.admin("PATCH", `/employees/${a.employeeId}`, { panNumber: "" }));
});

test("HR can be an employee with a payslip, but can't change anything of their own", async () => {
  const login = await ok(a.admin("POST", "/users", { firstName: "Hema", lastName: "R", email: "hema@a.example", password: PASSWORD, roleId: a.hrRoleId }));
  await skipFirstPassword();
  const hr = client();
  await ok(signIn(hr, "hema@a.example"));
  assert.ok(!(await ok(hr("GET", "/auth/me"))).user.permissions.includes("own.payslips"));

  const { workEmail: _, password: __, ...details } = newEmployee("Hema", { basicSalaryRupees: 40000 });
  assert.equal((await hr("POST", "/employees", { ...details, loginId: login.id })).status, 403);
  const own = await ok(a.admin("POST", "/employees", { ...details, loginId: login.id }));
  assert.equal((await a.admin("POST", "/employees", { ...details, loginId: login.id })).status, 409);
  const other = (await ok(b.admin("GET", "/users"))).data[0].id;
  assert.equal((await a.admin("POST", "/employees", { ...details, loginId: other })).status, 404);

  const { user } = await ok(hr("GET", "/auth/me"));
  assert.equal(user.roleName, "HR");
  assert.ok(user.permissions.includes("own.payslips") && user.permissions.includes("payroll.prepare"));

  const assignment = (employeeId: string) => ({ employeeId, monthlyBasicRupees: 40000, pfApplicable: false, effectiveFrom: "2025-04-01" });
  const tax = { method: "automatic", fixedMonthlyRupees: 0, earlierIncomeRupees: 0, earlierTdsRupees: 0 };
  assert.equal((await hr("PATCH", `/employees/${own.id}`, { bankName: "X" })).status, 403);
  assert.equal((await hr("POST", "/salary-structure/assignments", assignment(own.id))).status, 403);
  const ownTax = await hr("PUT", `/payroll/tax/${own.id}/2026-2027`, tax);
  assert.equal(ownTax.status, 403, JSON.stringify(ownTax.json));
  await ok(a.admin("PUT", `/payroll/tax/${own.id}/2026-2027`, tax));
  await ok(hr("PATCH", `/employees/${a.employeeId}`, { bankName: "HDFC" }));
  await ok(hr("POST", "/salary-structure/assignments", assignment(a.employeeId)));
  await ok(a.admin("POST", "/salary-structure/assignments", assignment(own.id)));

  const run = (await ok(hr("POST", "/payroll/runs", { financialYear: "2026-2027", period: "202612" }))).data;
  // Working a draft out again gives its payslips new IDs.
  let draft = run;
  const lineOf = (name: string) => draft.lines.find((l: any) => l.employeeName.startsWith(name)).id;
  const [mine, staffLine] = ["Hema", "Staff"];
  const leave = (name: string) => ({ entries: [{ lineId: lineOf(name), days: 1 }] });
  assert.equal((await hr("PUT", `/payroll/runs/${run.id}/unpaid-leave`, leave(mine))).status, 403);
  draft = (await ok(hr("PUT", `/payroll/runs/${run.id}/unpaid-leave`, leave(staffLine)))).data;
  const bonus = (name: string, amountRupees = 500) => ({ lineId: lineOf(name), kind: "bonus", label: "", amountRupees });
  const save = async (c: Client, ...entries: unknown[]) => {
    const saved = await c("PUT", `/payroll/runs/${run.id}/adjustments`, { basedOn: draft.generatedAt, entries });
    draft = saved.json?.data ?? draft;
    return saved;
  };
  assert.equal((await save(hr, bonus(mine))).status, 403);
  await ok(save(a.admin, bonus(mine)));
  // HR can still change other people's, as long as their own bonus stays the same.
  await ok(save(hr, bonus(mine), bonus(staffLine)));
  assert.equal((await save(hr, bonus(mine, 900), bonus(staffLine))).status, 403);
  assert.equal((await save(hr, bonus(staffLine))).status, 403);

  assert.equal((await hr("POST", `/payroll/runs/${run.id}/lock`)).status, 403);
  await ok(a.admin("POST", `/payroll/runs/${run.id}/lock`));
  const payslips = (await ok(hr("GET", "/payslips"))).data;
  assert.equal(payslips.length, 1);
});

test("only an admin gives out roles, and HR can't take over a login with more access", async () => {
  const hr = await staff("Helper", ["employees.manage", "logins.manage"]);
  const users = (await ok(a.admin("GET", "/users?pageSize=100"))).data;
  const me = users.find((u: any) => u.email === a.email);
  const employeeRole = await roleId(a.admin, "Employee");
  const staffUser = users.find((u: any) => u.email === "staff@a.example");
  const [adminRole, custom] = [await roleId(a.admin, "Company admin"), users.find((u: any) => u.role.name.startsWith("Role "))];

  assert.equal((await hr("PUT", `/users/${staffUser.id}/role`, { roleId: adminRole })).status, 403);
  assert.equal((await a.admin("PUT", `/users/${me.id}/role`, { roleId: a.hrRoleId })).status, 400);
  assert.equal((await a.admin("PUT", `/users/${custom.id}/role`, { roleId: employeeRole })).status, 400);
  assert.equal((await a.admin("PUT", `/users/${staffUser.id}/role`, { roleId: b.hrRoleId })).status, 404);
  assert.equal((await b.admin("PUT", `/users/${staffUser.id}/role`, { roleId: b.hrRoleId })).status, 404);
  assert.equal((await a.admin("POST", "/users", { firstName: "E", lastName: "E", email: "e@a.example", password: PASSWORD, roleId: employeeRole })).status, 400);

  // Resetting a password is fine for an employee, until they get more access.
  const reset = () => hr("POST", `/employees/${a.employeeId}/login/reset-password`);
  const { temporaryPassword } = await ok(reset());
  await skipFirstPassword();
  const person = client();
  await ok(signIn(person, "staff@a.example", { password: temporaryPassword }));
  assert.equal((await person("GET", "/employees")).status, 403);
  await ok(a.admin("PUT", `/users/${staffUser.id}/role`, { roleId: a.hrRoleId }));
  assert.equal((await person("GET", "/employees")).status, 200, "the new role counts at once");
  assert.equal((await reset()).status, 403);
  assert.equal((await hr("PUT", `/employees/${a.employeeId}/login/active`, { active: false })).status, 403);

  // Changing the role itself also counts at once, and it can't be deleted while used.
  const role = (await ok(a.admin("POST", "/roles", { name: "Lead", permissions: ["employees.manage"] }))).data;
  assert.deepEqual(role.permissions, ["employees.view", "employees.manage"]);
  await ok(a.admin("PUT", `/users/${staffUser.id}/role`, { roleId: role.id }));
  assert.equal((await person("GET", "/employees")).status, 200);
  await ok(a.admin("PUT", `/roles/${role.id}`, { name: "Lead", permissions: ["business.view"] }));
  assert.equal((await person("GET", "/employees")).status, 403);
  assert.equal((await person("GET", "/clients")).status, 200);
  assert.equal((await a.admin("DELETE", `/roles/${role.id}`)).status, 409);
  await ok(a.admin("PUT", `/users/${staffUser.id}/role`, { roleId: employeeRole }));
  assert.equal((await person("GET", "/clients")).status, 403);
  await ok(a.admin("DELETE", `/roles/${role.id}`));
  const actions = await db.auditLog.findMany({ where: { action: { startsWith: "role." } }, select: { action: true } });
  assert.ok(["role.created", "role.changed", "role.deleted"].every((x) => actions.some((l) => l.action === x)));
});

test("designations and work locations are lists that employees choose from", async () => {
  for (const path of ["/designations", "/work-locations"]) {
    const field = path === "/designations" ? "designation" : "workLocation";
    const { data: item } = await ok(a.admin("POST", path, { name: "  North   Wing " }));
    assert.equal(item.name, "North Wing");
    assert.equal((await a.admin("POST", path, { name: "north wing" })).status, 409);
    await ok(b.admin("POST", path, { name: "North Wing" }));
    assert.equal((await b.admin("PUT", `${path}/${item.id}`, { name: "Mine" })).status, 404);
    assert.equal((await b.admin("DELETE", `${path}/${item.id}`)).status, 404);

    assert.equal((await a.admin("PATCH", `/employees/${a.employeeId}`, { [field]: "Nowhere" })).status, 400);
    await ok(a.admin("PATCH", `/employees/${a.employeeId}`, { [field]: "NORTH wing" }));
    assert.equal((await a.admin("DELETE", `${path}/${item.id}`)).status, 409);
    await ok(a.admin("PUT", `${path}/${item.id}`, { name: "South Wing" }));
    assert.equal((await ok(a.admin("GET", `/employees/${a.employeeId}`)))[field], "South Wing");
    await ok(a.admin("PATCH", `/employees/${a.employeeId}`, { [field]: "" }));
    await ok(a.admin("DELETE", `${path}/${item.id}`));
  }
  assert.equal((await a.admin("POST", "/work-locations", { name: "Moon", state: "ZZ" })).status, 400);
});

test("holidays, leave types and the week are set for each company", async () => {
  const { data: types } = await ok(a.admin("GET", "/leave-types"));
  assert.deepEqual(types.map((t: any) => [t.code, t.paid]), [["CL", true], ["SL", true], ["UL", false]]);
  assert.equal((await a.admin("POST", "/leave-types", { name: "Other", code: "cl", paid: true })).status, 409);
  await ok(a.admin("DELETE", `/leave-types/${types[1].id}`));
  await ok(a.admin("POST", "/leave-types", { name: "Sick leave", code: "SL", paid: true }));
  const { data: holiday } = await ok(a.admin("POST", "/holidays", { name: "Republic Day", date: "2027-01-26" }));
  assert.equal(holiday.date, "2027-01-26");
  assert.equal((await a.admin("POST", "/holidays", { name: "Again", date: "2027-01-26" })).status, 409);
  const many = (...dates: string[]) => a.admin("POST", "/holidays/many", { holidays: dates.map((date) => ({ name: "Festival", date })) });
  assert.deepEqual(await ok(many("2027-01-26", "2027-03-23", "2027-10-29")), { data: { added: 2 } });
  assert.deepEqual((await ok(a.admin("GET", "/holidays"))).data.map((h: any) => h.name), ["Republic Day", "Festival", "Festival"], "the one that was there stays");
  assert.equal((await many()).status, 400);
  assert.equal((await many("2027-05-01", "2027-02-30")).status, 400);
  assert.equal((await ok(a.admin("GET", "/holidays"))).data.length, 3, "all or nothing");
  assert.equal((await b.admin("DELETE", `/holidays/${holiday.id}`)).status, 404);
  assert.equal((await ok(b.admin("GET", "/holidays"))).data.length, 0);

  assert.equal((await a.admin("PATCH", "/setup", { daysOff: [0, 1, 2, 3, 4, 5, 6] })).status, 400);
  assert.equal((await a.admin("PATCH", "/setup", { employeeCodePrefix: "A B" })).status, 400);
  const setup = await ok(a.admin("PATCH", "/setup", { daysOff: [6, 0, 6] }));
  assert.deepEqual(setup.daysOff, [0, 6]);
  assert.deepEqual((await ok(b.admin("GET", "/setup"))).daysOff, [0]);
});

test("employee codes follow the company's format and are never given twice", async () => {
  const before = await ok(b.admin("GET", "/setup"));
  assert.equal(before.nextEmployeeCode, "EMP002");
  assert.equal((await ok(b.admin("PATCH", "/setup", { employeeCodePrefix: "kmp-", employeeCodeDigits: 4 }))).nextEmployeeCode, "KMP-0002");
  const add = (n: number) => b.admin("POST", "/employees", {
    firstName: `P${n}`, lastName: "Q", workEmail: `p${n}@b.example`, password: PASSWORD, dateOfJoining: "2025-04-01",
  });
  const added = await Promise.all([1, 2, 3, 4].map((n) => ok(add(n))));
  assert.deepEqual(added.map((e) => e.employeeCode).sort(), ["KMP-0002", "KMP-0003", "KMP-0004", "KMP-0005"]);
});

test("codes from another system can be typed, and don't upset the company's own numbering", async () => {
  let n = 0;
  const add = (employeeCode?: string) => b.admin("POST", "/employees", {
    firstName: "Old", lastName: `N${++n}`, workEmail: `old${n}@b.example`, password: PASSWORD, dateOfJoining: "2025-04-01", employeeCode,
  });
  const old = await ok(add(" HO/2023_0145 "));
  assert.equal(old.employeeCode, "HO/2023_0145");
  await ok(add("20230146"));
  assert.equal((await ok(add(""))).employeeCode, "KMP-0006", "an empty one gets the next");
  await ok(add("KMP-0100"));
  assert.equal((await ok(add())).employeeCode, "KMP-0101");

  const taken = await add("ho/2023_0145");
  assert.deepEqual([taken.status, taken.json.error.message], [409, "Old N1 already has the employee code HO/2023_0145"]);
  await ok(add("HO/2023X0145"));
  for (const bad of ["A B", "-1", "x".repeat(31), "<b>"]) assert.equal((await add(bad)).status, 400, bad);
  // Two people with the same code at once: only one gets it.
  assert.deepEqual((await Promise.all([add("TWIN-1"), add("twin-1")])).map((r) => r.status).sort(), [201, 409]);

  const change = (employeeCode: string) => b.admin("PATCH", `/employees/${old.id}`, { employeeCode });
  assert.equal((await change("KMP-0100")).status, 409);
  assert.equal((await ok(change("ho/2023_0145"))).employeeCode, "ho/2023_0145", "only the capitals changed");
  assert.equal((await ok(change("HO-7"))).employeeCode, "HO-7");

  // The first code in a new format counts on from the others, but not from a date.
  assert.equal((await ok(b.admin("PATCH", "/setup", { employeeCodePrefix: "NEW", employeeCodeDigits: 3 }))).nextEmployeeCode, "NEW146");
});
