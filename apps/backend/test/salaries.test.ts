/** Salary structures and what people are paid, through the real API and database. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { backendDir, ok, PASSWORD, startApp } from "./harness.js";

const { db, client, createCompany } = startApp("payroll_salaries_test", async () => {
  [a, b] = await Promise.all([createCompany("a"), createCompany("b")]);
});
let a: Awaited<ReturnType<typeof createCompany>>;
let b: Awaited<ReturnType<typeof createCompany>>;

test("a Basic only salary is saved, checked and paid, and replaces the earlier one", async () => {
  const assign = (salary: object) =>
    b.admin("POST", "/salary-structure/assignments", { employeeId: b.employeeId, effectiveFrom: "2026-12-01", ...salary });
  await ok(assign({ salaryStructureId: b.structureId, annualCtcRupees: 600000 }));
  // The same start date: the one saved last must win.
  const saved = (await ok(assign({ monthlyBasicRupees: 20000, pfApplicable: true }))).data;
  assert.equal(saved.salaryStructureId, null);
  assert.equal(saved.monthlyBasicRupees, 20000);

  assert.equal((await assign({})).status, 400);
  assert.equal((await assign({ monthlyBasicRupees: 0, pfApplicable: true })).status, 400);
  assert.equal((await a.admin("POST", "/salary-structure/assignments", {
    employeeId: b.employeeId, effectiveFrom: "2026-12-01", monthlyBasicRupees: 1, pfApplicable: false,
  })).status, 404, "another company's employee");

  const run = (await ok(b.admin("POST", "/payroll/runs", { financialYear: "2026-2027", period: "202612" }))).data;
  const [line] = run.lines;
  assert.deepEqual([line.grossSalaryRupees, line.deductionsRupees, line.netSalaryRupees], [20000, 2400, 17600]);
  assert.deepEqual(line.salaryComponents.map((c: any) => [c.componentName, c.amountRupees]), [["Basic", 20000], ["Provident Fund", 2400]]);
});

test("employees sort by salary and PF, with nobody skipped between pages", async () => {
  await ok(b.admin("POST", "/departments", { name: "Sorting" }));
  const add = async (firstName: string, salary?: object) => {
    const { id } = await ok(b.admin("POST", "/employees", {
      firstName, lastName: "Sort", workEmail: `${firstName}@sort.example`, password: PASSWORD,
      dateOfJoining: "2025-04-01", annualCtcRupees: 0, basicSalaryRupees: 0, department: "Sorting",
    }));
    if (salary) await ok(b.admin("POST", "/salary-structure/assignments", { employeeId: id, effectiveFrom: "2025-04-01", ...salary }));
  };
  await add("Unset");
  await add("Middle", { monthlyBasicRupees: 30000, pfApplicable: true }); // 3,60,000 a year
  await add("Low", { monthlyBasicRupees: 10000, pfApplicable: false }); // 1,20,000 a year
  await add("High", { salaryStructureId: b.structureId, annualCtcRupees: 500000 });

  const names = async (sortField: string, sortOrder: string) => {
    const pages = [];
    for (const page of [1, 2, 3, 4]) {
      pages.push(await ok(b.admin("GET", `/employees?search=Sorting&pageSize=1&page=${page}&sortField=${sortField}&sortOrder=${sortOrder}`)));
    }
    assert.ok(pages.every((p: any) => p.total === 4));
    return pages.map((p: any) => p.data[0].name.split(" ")[0]);
  };
  assert.deepEqual(await names("salary", "asc"), ["Low", "Middle", "High", "Unset"]);
  assert.deepEqual(await names("salary", "desc"), ["High", "Middle", "Low", "Unset"]);
  assert.deepEqual(await names("pf", "desc"), ["Middle", "Low", "High", "Unset"]);
  assert.equal(new Set(await names("department", "asc")).size, 4);
});

test("PF can't be added to a structure that has no Basic", async () => {
  const pf = (await ok(b.admin("GET", "/salary-structure/components"))).data.find((c: any) => c.code === "PF");
  const create = (...ids: string[]) =>
    b.admin("POST", "/salary-structure/structures", { name: "PF test", components: ids.map((id) => ({ salaryComponentId: id })) });
  assert.equal((await create(pf.id)).status, 400);
  assert.equal((await create(b.componentId, pf.id)).status, 201);
});

test("every company starts with the same salary structures", async () => {
  const setup = async (companyId: bigint) =>
    (await db.salaryStructure.findMany({
      where: { companyId }, orderBy: { name: "asc" },
      include: { components: { orderBy: { displayOrder: "asc" }, include: { component: true } } },
    })).map((s) => [s.name, s.isDefault, s.components.map(({ displayOrder, component: c }) =>
      [displayOrder, c.name, c.code, c.type, c.calculationType, Number(c.defaultValue), c.displayOrder])]);

  await ok(client()("POST", "/auth/register", {
    companyName: "Starter", adminEmail: "admin@starter.example", adminPassword: PASSWORD, adminFirstName: "S", adminLastName: "T",
  }));
  const { companyId } = await db.user.findFirstOrThrow({ where: { email: "admin@starter.example" } });
  const expected = await setup(companyId);
  assert.deepEqual(expected.map(([name, , parts]) => [name, (parts as unknown[]).length]), [["Fixed Basic with PF", 3], ["No PF", 4], ["With PF", 5]]);

  // A company from before this existed gets them from the migration; one with its own setup is left alone.
  const { id: older } = await db.company.create({ data: { name: "Older" } });
  const { id: own } = await db.company.create({ data: { name: "Own", salaryStructures: { create: { name: "Mine" } } } });
  const sql = readFileSync(resolve(backendDir, "prisma/migrations/20261224100000_starter_salaries/migration.sql"), "utf8");
  await db.$executeRawUnsafe(sql);
  await db.$executeRawUnsafe(sql);
  assert.deepEqual(await setup(older), expected);
  assert.deepEqual(await setup(own), [["Mine", false, []]]);
  assert.equal(await db.salaryComponent.count({ where: { companyId: { in: [older, own] } } }), 6);
});

test("salary structures and components can be deleted once nobody is paid by them", async () => {
  const c = await createCompany("deleting");
  const del = (path: string, who = c.admin) => who("DELETE", `/salary-structure/${path}`);
  const list = async (kind: string) => (await ok(c.admin("GET", `/salary-structure/${kind}`))).data;
  const assign = (salary: object, effectiveFrom: string) =>
    c.admin("POST", "/salary-structure/assignments", { employeeId: c.employeeId, effectiveFrom, ...salary });

  assert.equal((await del(`structures/${c.structureId}`, a.admin)).status, 404, "another company's");
  assert.equal((await del(`components/${c.componentId}`, a.admin)).status, 404, "another company's");
  await ok(assign({ salaryStructureId: c.structureId, annualCtcRupees: 600000 }, "2025-04-01"));
  assert.equal((await del(`structures/${c.structureId}`)).status, 409, "someone is paid by it");
  assert.match((await del(`components/${c.componentId}`)).json.error.message, /is used in /);
  assert.equal((await list("structures")).find((s: any) => s.id === c.structureId).employeeCount, 1);

  // Moved to another salary in December: November still needs the old structure.
  await ok(assign({ monthlyBasicRupees: 20000, pfApplicable: false }, "2026-12-01"));
  for (const s of await list("structures")) assert.equal((await del(`structures/${s.id}`)).status, 204);
  assert.deepEqual(await list("structures"), []);
  assert.equal((await del(`structures/${c.structureId}`)).status, 404, "already deleted");
  assert.equal((await assign({ salaryStructureId: c.structureId, annualCtcRupees: 1 }, "2026-12-01")).status, 404);
  assert.equal((await c.admin("PUT", `/salary-structure/structures/${c.structureId}`, { name: "X" })).status, 404);
  for (const x of await list("components")) assert.equal((await del(`components/${x.id}`)).status, 204);
  assert.deepEqual(await list("components"), []);
  assert.equal(await db.salaryStructure.count({ where: { company: { name: "Company deleting" } } }), 1, "only the one still needed is kept");
  assert.equal(await db.salaryComponent.count({ where: { company: { name: "Company deleting" } } }), 1);

  const run = (await ok(c.admin("POST", "/payroll/runs", { financialYear: "2026-2027", period: "202611" }))).data;
  assert.deepEqual(run.lines[0].salaryComponents.map((x: any) => [x.componentCode, x.amountRupees]), [["BASIC", 25000]]);

  const basic = { name: "Basic", code: "BASIC", type: "earning", calculationType: "flat", defaultValue: 100 };
  await ok(c.admin("POST", "/salary-structure/components", basic));
  assert.equal((await c.admin("POST", "/salary-structure/components", basic)).status, 409, "a code is used once");
});
