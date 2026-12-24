/**
 * Security tests: roles, company isolation and sign-in, through the real API and database.
 *
 * They use a separate `payroll_test` schema, which is wiped at the start of every run.
 * Set TEST_DATABASE_URL to use another database; its schema name must end in "_test".
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { resolve } from "node:path";
import { config } from "dotenv";
import { PrismaClient } from "@prisma/client";
import { authenticator } from "otplib";
import { createApp } from "../src/app.js";
import { loadEnv } from "../src/config/env.js";
import { createLogger, setLogger } from "../src/common/logger.js";
import { withTenant } from "../src/common/database/prisma.js";

const backendDir = resolve(import.meta.dirname, "..");
config({ path: resolve(backendDir, "../../.env") });
config({ path: resolve(backendDir, ".env") });

function testDatabaseUrl(): string {
  if (process.env.NODE_ENV === "production") throw new Error("Tests must not run in production");
  const url = new URL(process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL ?? "");
  if (!process.env.TEST_DATABASE_URL) url.searchParams.set("schema", "payroll_test");
  if (!/^[a-z_]+_test$/.test(url.searchParams.get("schema") ?? "")) {
    throw new Error('The test database schema must end in "_test", because it is wiped');
  }
  return url.toString();
}

const databaseUrl = testDatabaseUrl();
const schema = new URL(databaseUrl).searchParams.get("schema")!;
const db = new PrismaClient({ datasources: { db: { url: databaseUrl } }, log: [] });
const PASSWORD = "Test-password-1";

let server: Server;
let baseUrl: string;

function client() {
  const jar = new Map<string, string>();
  return async (method: string, path: string, body?: unknown) => {
    const res = await fetch(baseUrl + path, {
      method,
      redirect: "manual",
      headers: { "Content-Type": "application/json", cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const cookie of res.headers.getSetCookie()) {
      const [name, value] = cookie.split(";")[0].split("=");
      if (value) jar.set(name, value);
      else jar.delete(name);
    }
    const json: any = await res.json().catch(() => null);
    return { status: res.status, json, location: res.headers.get("location") };
  };
}
type Client = ReturnType<typeof client>;

const signIn = (c: Client, email: string, extra = {}) => c("POST", "/auth/login", { email, password: PASSWORD, ...extra });

async function ok(result: ReturnType<Client>) {
  const res = await result;
  assert.ok(res.status < 300, `expected success, got ${res.status} ${JSON.stringify(res.json)}`);
  return res.json;
}

/** Lets everyone added so far use the app with the password they were given. */
const skipFirstPassword = () => db.user.updateMany({ where: { NOT: { email: { endsWith: "@f.example" } } }, data: { mustChangePassword: false } });

async function createCompany(key: string, { ownPassword = true } = {}) {
  const admin = client();
  const email = `admin@${key}.example`;
  const companyName = `Company ${key}`;
  const registered = await ok(admin("POST", "/auth/register", {
    companyName, adminEmail: email, adminPassword: PASSWORD, adminFirstName: "Admin", adminLastName: key,
  }));
  const signedIn = await ok(signIn(admin, email));
  const session = await ok(admin("GET", "/auth/me"));
  for (const { user } of [registered, signedIn, session]) assert.equal(user.companyName, companyName);
  const employee = await ok(admin("POST", "/employees", {
    firstName: "Staff", lastName: key, workEmail: `Staff@${key}.example`, password: PASSWORD,
    dateOfJoining: "2025-04-01", annualCtcRupees: 600000, basicSalaryRupees: 25000,
  }));
  // Most tests are about something else than the first password.
  if (ownPassword) await skipFirstPassword();
  const { data: components } = await ok(admin("GET", "/salary-structure/components"));
  const component = components.find((c: any) => c.code === "BASIC");
  const structure = (await ok(admin("POST", "/salary-structure/structures", {
    name: "Standard", components: [{ salaryComponentId: component.id }],
  }))).data;
  return { admin, email, employeeId: employee.id, componentId: component.id, structureId: structure.id };
}
let a: Awaited<ReturnType<typeof createCompany>>;
let b: Awaited<ReturnType<typeof createCompany>>;

before(async () => {
  await db.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  execSync("npx --no-install prisma migrate deploy", {
    cwd: backendDir, env: { ...process.env, DATABASE_URL: databaseUrl }, stdio: ["ignore", "ignore", "inherit"],
  });
  const env = {
    ...loadEnv(), NODE_ENV: "test" as const, AUTH_RATE_LIMIT_MAX: 1000, AUTH_LOCKOUT_THRESHOLD: 3,
    GOOGLE_CLIENT_ID: "test-client", GOOGLE_CLIENT_SECRET: "test-secret", FRONTEND_URL: "http://frontend.test",
  };
  setLogger(createLogger({ ...env, LOG_LEVEL: "silent" }));
  server = createApp(env, db).listen(0);
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  [a, b] = await Promise.all([createCompany("a"), createCompany("b")]);
});

after(async () => {
  server?.close();
  await db.$disconnect();
});

test("every route rejects visitors who are not signed in", async () => {
  for (const path of ["/users", "/employees", "/payroll/runs", "/salary-structure/components", "/departments",
    "/clients", "/projects", "/domains", "/vms", "/payslips"]) {
    assert.equal((await client()("GET", path)).status, 401, path);
  }
});

test("employees cannot read or change company data", async () => {
  const staff = client();
  await ok(signIn(staff, "staff@a.example"));
  const run = (await ok(a.admin("POST", "/payroll/runs", { financialYear: "2026-2027", period: "202611" }))).data;
  const attempts: [string, string, unknown?][] = [
    ["GET", "/users"],
    ["POST", "/users", { firstName: "X", lastName: "Y", email: "x@a.example", password: PASSWORD, role: "company_admin" }],
    ["GET", "/employees"],
    ["GET", `/employees/${a.employeeId}`],
    ["POST", "/employees", {}],
    ["PATCH", `/employees/${a.employeeId}`, { basicSalaryRupees: 999999 }],
    ["GET", "/departments"],
    ["POST", "/departments", { name: "X" }],
    ["GET", "/payroll/runs"],
    ["GET", `/payroll/runs/${run.id}`],
    ["POST", "/payroll/runs", { financialYear: "2026-2027", period: "202610" }],
    ["DELETE", `/payroll/runs/${run.id}`],
    ["GET", "/salary-structure/components"],
    ["GET", "/salary-structure/structures"],
    ["GET", "/salary-structure/assignments"],
    ["POST", "/salary-structure/assignments", {}],
  ];
  for (const [method, path, body] of attempts) {
    assert.equal((await staff(method, path, body)).status, 403, `${method} ${path}`);
  }
  assert.equal((await staff("GET", "/auth/me")).status, 200);
  assert.equal((await a.admin("GET", `/payroll/runs/${run.id}`)).status, 200, "the run must still exist");
});

test("HR can run payroll but cannot manage portal users", async () => {
  await ok(a.admin("POST", "/users", { firstName: "H", lastName: "R", email: "HR@a.example", password: PASSWORD, role: "hr" }));
  const hr = client();
  await skipFirstPassword();
  await ok(signIn(hr, "hr@a.example"));
  assert.equal((await hr("GET", "/employees")).status, 200);
  assert.equal((await hr("GET", "/payroll/runs")).status, 200);
  assert.equal((await hr("GET", "/users")).status, 403);
  assert.equal((await hr("POST", "/users", {})).status, 403);
});

test("lists only contain the signed-in company's records", async () => {
  const users = await ok(a.admin("GET", "/users?pageSize=100"));
  assert.ok(users.total >= 2);
  assert.ok(users.data.every((u: any) => u.email.endsWith("@a.example")));
  const employees = await ok(a.admin("GET", "/employees?pageSize=100"));
  assert.deepEqual(employees.data.map((e: any) => e.id), [a.employeeId]);
});

test("another company's IDs are rejected", async () => {
  const assign = (employeeId: string, salaryStructureId: string) =>
    a.admin("POST", "/salary-structure/assignments", { employeeId, salaryStructureId, annualCtcRupees: 600000, effectiveFrom: "2026-01-01" });
  assert.equal((await assign(b.employeeId, a.structureId)).status, 404);
  assert.equal((await assign(a.employeeId, b.structureId)).status, 404);
  assert.equal((await a.admin("POST", "/salary-structure/structures", { name: "X", components: [{ salaryComponentId: b.componentId }] })).status, 404);
  assert.equal((await a.admin("PUT", `/salary-structure/structures/${a.structureId}`, { components: [{ salaryComponentId: b.componentId }] })).status, 404);
  assert.equal((await a.admin("PUT", `/salary-structure/structures/${b.structureId}`, { name: "X" })).status, 404);
  assert.equal((await a.admin("PUT", `/salary-structure/components/${b.componentId}`, { name: "X" })).status, 404);
  assert.equal((await a.admin("GET", `/employees/${b.employeeId}`)).status, 404);
  assert.equal((await a.admin("PATCH", `/employees/${b.employeeId}`, { firstName: "X" })).status, 404);
  assert.equal((await assign(a.employeeId, a.structureId)).status, 201, "own IDs still work");
  assert.match(a.employeeId, /^[0-9a-f-]{36}$/, "addresses use random IDs");
  for (const id of ["1", "abc"]) assert.equal((await a.admin("GET", `/employees/${id}`)).status, 404, "numeric IDs are not accepted");
});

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

test("departments are a managed list for each company", async () => {
  const create = (admin: Client, name: string) => admin("POST", "/departments", { name });
  const { data: sales } = await ok(create(a.admin, "  Field   Sales "));
  assert.equal(sales.name, "Field Sales");
  assert.equal((await create(a.admin, "field sales")).status, 409, "capitals don't make it a new one");
  assert.equal((await create(a.admin, " ")).status, 400);
  assert.equal((await create(b.admin, "Field Sales")).status, 201, "another company can use the same name");

  // Company b can't see, change or use it.
  const { data: seenByB } = await ok(b.admin("GET", "/departments"));
  assert.ok(seenByB.every((d: any) => d.id !== sales.id));
  assert.equal((await b.admin("PATCH", `/departments/${sales.id}`, { name: "X" })).status, 404);
  assert.equal((await b.admin("DELETE", `/departments/${sales.id}`)).status, 404);

  const setDepartment = (department: string) => a.admin("PATCH", `/employees/${a.employeeId}`, { department });
  assert.equal((await setDepartment("Unknown")).status, 400);
  assert.equal((await ok(setDepartment("FIELD SALES"))).department, "Field Sales");
  assert.equal((await a.admin("DELETE", `/departments/${sales.id}`)).status, 409, "it has an employee");

  assert.equal((await ok(a.admin("PATCH", `/departments/${sales.id}`, { name: "Sales" }))).data.employeeCount, 1);
  const filtered = await ok(a.admin("GET", "/employees?department=Sales"));
  assert.deepEqual(filtered.data.map((e: any) => [e.id, e.department]), [[a.employeeId, "Sales"]]);

  assert.equal((await ok(setDepartment(""))).department, null);
  assert.equal((await a.admin("DELETE", `/departments/${sales.id}`)).status, 204);
});

test("the database isolates companies even when a query forgets the filter", async () => {
  const [company] = await db.company.findMany({ where: { name: "Company a" } });
  const other = await db.company.findFirstOrThrow({ where: { name: "Company b" } });
  await withTenant(db, company.id, async (tx) => {
    assert.ok((await tx.user.findMany()).every((u) => u.companyId === company.id));
    assert.deepEqual((await tx.company.findMany()).map((c) => c.id), [company.id]);
    // The switch the old policies honoured must no longer do anything.
    await tx.$executeRaw`SELECT set_config('app.bypass_rls', 'true', true)`;
    assert.deepEqual((await tx.employee.findMany()).map((e) => e.companyId), [company.id]);
    assert.equal((await tx.employee.updateMany({ where: { companyId: other.id }, data: { firstName: "X" } })).count, 0);
  });
  await assert.rejects(withTenant(db, company.id, (tx) =>
    tx.auditLog.create({ data: { companyId: other.id, action: "x", entityType: "x" } })), /row-level security/);
  await assert.rejects(withTenant(db, company.id, (tx) => tx.auditLog.deleteMany()), /permission denied/);
});

test("every company table is protected", async () => {
  const unprotected = await db.$queryRaw<{ table: string }[]>`
    SELECT c.relname::text AS "table" FROM pg_class c
    WHERE c.relnamespace = current_schema()::regnamespace AND c.relkind = 'r' AND c.relname <> '_prisma_migrations'
      AND (NOT c.relrowsecurity OR NOT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid)
        OR NOT has_table_privilege('payroll_app', c.oid, 'SELECT'))`;
  assert.deepEqual(unprotected, []);
});

test("deactivated users cannot sign in, stay signed in or reactivate themselves", async () => {
  const email = "left@a.example";
  await ok(a.admin("POST", "/users", { firstName: "L", lastName: "L", email, password: PASSWORD, role: "hr" }));
  const user = client();
  await ok(signIn(user, email));
  await db.user.updateMany({ where: { email }, data: { status: "inactive" } });

  assert.equal((await user("GET", "/auth/me")).status, 401);
  assert.equal((await user("POST", "/auth/refresh")).status, 401);
  assert.equal((await signIn(client(), email)).status, 401);

  // A temporary lockout must not turn "inactive" into "locked", which expires.
  for (let i = 0; i < 3; i++) await client()("POST", "/auth/login", { email, password: "wrong" });
  await db.user.updateMany({ where: { email }, data: { lockedUntil: new Date(0) } });
  assert.equal((await signIn(client(), email)).status, 401);
  assert.equal((await db.user.findFirstOrThrow({ where: { email } })).status, "inactive");
});

test("repeated wrong passwords lock the account until the lock expires", async () => {
  const email = "locked@a.example";
  await ok(a.admin("POST", "/users", { firstName: "L", lastName: "L", email, password: PASSWORD, role: "hr" }));
  for (let i = 0; i < 3; i++) await client()("POST", "/auth/login", { email, password: "wrong" });
  assert.equal((await signIn(client(), email)).status, 401);
  await db.user.updateMany({ where: { email }, data: { lockedUntil: new Date(0) } });
  await ok(signIn(client(), email));
  assert.equal((await db.user.findFirstOrThrow({ where: { email } })).status, "active");
});

test("Google sign-in checks state, verified email, status and MFA", async (t) => {
  let profile: Record<string, unknown> = {};
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, "fetch", (async (input: any, init: any) => {
    const url = String(input);
    if (url.startsWith("https://oauth2.googleapis.com/")) return Response.json({ access_token: "t" });
    if (url.startsWith("https://www.googleapis.com/")) return Response.json(profile);
    return realFetch(input, init);
  }) as typeof fetch);

  const google = async (p: Record<string, unknown>, forgeState = false) => {
    profile = p;
    const c = client();
    const start = await c("GET", "/auth/google");
    const state = forgeState ? "forged" : new URL(start.location!).searchParams.get("state");
    const { location } = await c("GET", `/auth/google/callback?code=x&state=${state}`);
    return { location, signedIn: (await c("GET", "/auth/me")).status === 200 };
  };
  const refused = async (result: ReturnType<typeof google>, error: string) =>
    assert.deepEqual(await result, { location: `http://frontend.test/login?error=${error}`, signedIn: false });

  const admin = { email: "Admin@A.example", verified_email: true };
  assert.deepEqual(await google(admin), { location: "http://frontend.test/", signedIn: true });
  await refused(google(admin, true), "google_expired");
  await refused(google({ ...admin, verified_email: false }), "google_unverified");
  await refused(google({ email: "nobody@a.example", verified_email: true }), "google_not_registered");

  // No cookie at all: the victim was sent a ready-made callback link.
  assert.equal((await client()("GET", "/auth/google/callback?code=x&state=")).location, "http://frontend.test/login?error=google_expired");

  const { secret } = await ok(b.admin("POST", "/auth/mfa/enroll"));
  await ok(b.admin("POST", "/auth/mfa/verify", { totpCode: authenticator.generate(secret) }));
  await refused(google({ email: b.email, verified_email: true }), "google_mfa_required");
  const withoutCode = await signIn(client(), b.email);
  assert.equal(withoutCode.json.error.details.mfaRequired, true);
  await ok(signIn(client(), b.email, { totpCode: authenticator.generate(secret) }));
});

test("clients, projects, domains and VMs stay inside their company and link up", async () => {
  const PATHS = ["/clients", "/projects", "/domains", "/vms"];
  const add = async (who: Client, path: string, body: object) => (await ok(who("POST", path, body))).data;

  const acme = await add(a.admin, "/clients", { name: "Acme", email: "", notes: " hi " });
  assert.deepEqual([acme.status, acme.email, acme.notes, acme.projectCount], ["active", null, "hi", 0]);
  const beta = await add(a.admin, "/clients", { name: "Beta" });
  const site = await add(a.admin, "/projects", { name: "Site", clientId: acme.id, leadId: a.employeeId, startDate: "2026-01-01" });
  assert.deepEqual([site.client.name, site.lead.id, site.startDate], ["Acme", a.employeeId, "2026-01-01"]);
  const inner = await add(a.admin, "/projects", { name: "Internal" });
  // The project's client wins over a different one.
  const domain = await add(a.admin, "/domains", {
    name: "WWW.Acme.example", projectId: site.id, clientId: beta.id, expiresOn: "2027-01-31", yearlyCostRupees: 999.5, autoRenew: true,
  });
  assert.deepEqual([domain.name, domain.client.name, domain.expiresOn, domain.yearlyCostRupees], ["www.acme.example", "Acme", "2027-01-31", 999.5]);
  const vm = await add(a.admin, "/vms", { name: "web-1", projectId: inner.id, clientId: beta.id, ipAddress: "10.0.0.1", cpuCores: 2 });
  assert.equal(vm.client.name, "Beta");

  // Another company, HR and employees.
  const theirs = await add(b.admin, "/clients", { name: "Acme" });
  await ok(a.admin("POST", "/users", { firstName: "H", lastName: "R", email: "hr2@a.example", password: PASSWORD, role: "hr" }));
  const [hr, staff] = [client(), client()];
  await skipFirstPassword();
  await ok(signIn(hr, "hr2@a.example"));
  await ok(signIn(staff, "staff@a.example"));
  const mine = [acme, site, domain, vm];
  for (const [i, path] of PATHS.entries()) {
    for (const who of [hr, staff]) {
      assert.equal((await who("GET", path)).status, 403, path);
      assert.equal((await who("POST", path, { name: "x.example" })).status, 403, path);
      assert.equal((await who("PUT", `${path}/${mine[i].id}`, { name: "x.example" })).status, 403, path);
      assert.equal((await who("DELETE", `${path}/${mine[i].id}`)).status, 403, path);
    }
    const seen = (await ok(b.admin("GET", path))).data.map((r: any) => r.id);
    assert.deepEqual(seen, path === "/clients" ? [theirs.id] : [], path);
    assert.equal((await b.admin("PUT", `${path}/${mine[i].id}`, { name: "x.example" })).status, 404, path);
    assert.equal((await b.admin("DELETE", `${path}/${mine[i].id}`)).status, 404, path);
    assert.equal((await a.admin("PUT", `${path}/1`, { name: "x.example" })).status, 404, path);
  }
  for (const [path, body] of [
    ["/projects", { name: "x", clientId: acme.id }], ["/projects", { name: "x", leadId: a.employeeId }],
    ["/domains", { name: "x.example", projectId: site.id }], ["/domains", { name: "x.example", clientId: acme.id }],
    ["/vms", { name: "x", projectId: site.id }], ["/vms", { name: "x", clientId: acme.id }],
  ] as const) assert.equal((await b.admin("POST", path, body)).status, 404, `${path} ${JSON.stringify(body)}`);
  const other = (await db.client.findUniqueOrThrow({ where: { id: theirs.id } })).companyId;
  await assert.rejects(db.domain.create({ data: { companyId: other, name: "x.example", clientId: acme.id } }), /Foreign key/, "the database refuses it too");

  // Bad input, duplicates and records in use.
  for (const [path, body] of [
    ["/clients", { name: " " }], ["/clients", { name: "x", email: "nope" }], ["/domains", { name: "not a domain" }],
    ["/vms", { name: "x", ipAddress: "999.1.1.1" }], ["/projects", { name: "x", startDate: "2026-02-01", dueDate: "2026-01-01" }],
    ["/projects", { name: "x", dueDate: "2026-02-31" }], ["/clients", { name: "x", status: "vip" }],
  ] as const) assert.equal((await a.admin("POST", path, body)).status, 400, `${path} ${JSON.stringify(body)}`);
  assert.equal((await a.admin("POST", "/clients", { name: "ACME" })).status, 409);
  assert.equal((await a.admin("POST", "/domains", { name: "www.acme.example" })).status, 409);
  assert.equal((await a.admin("DELETE", `/clients/${acme.id}`)).status, 409);
  assert.equal((await a.admin("DELETE", `/projects/${site.id}`)).status, 409);

  // Giving a project a client moves its VM to that client.
  await ok(a.admin("PUT", `/projects/${inner.id}`, { name: "Internal", clientId: acme.id }));
  assert.equal((await ok(a.admin("GET", "/vms"))).data[0].client.name, "Acme");
  const counts = (await ok(a.admin("GET", "/clients"))).data.map((c: any) => [c.name, c.projectCount, c.domainCount, c.vmCount]);
  assert.deepEqual(counts, [["Acme", 2, 1, 1], ["Beta", 0, 0, 0]]);

  // Saving a form with emptied fields clears them.
  const cleared = (await ok(a.admin("PUT", `/domains/${domain.id}`, { name: "acme.example", registrar: "", expiresOn: null, clientId: null }))).data;
  assert.deepEqual([cleared.expiresOn, cleared.project, cleared.client, cleared.yearlyCostRupees], [null, null, null, null]);

  for (const path of ["/domains", "/vms", "/projects"]) {
    for (const row of (await ok(a.admin("GET", path))).data) assert.equal((await a.admin("DELETE", `${path}/${row.id}`)).status, 204);
  }
  assert.equal((await a.admin("DELETE", `/clients/${acme.id}`)).status, 204);
});

test("a whole company can still be deleted, with everything linked together", async () => {
  const c = await createCompany("c");
  const { data: cl } = await ok(c.admin("POST", "/clients", { name: "Acme" }));
  const { data: pr } = await ok(c.admin("POST", "/projects", { name: "Site", clientId: cl.id, leadId: c.employeeId }));
  await ok(c.admin("POST", "/domains", { name: "x.example", projectId: pr.id }));
  await ok(c.admin("POST", "/vms", { name: "x", clientId: cl.id }));
  await ok(c.admin("POST", "/departments", { name: "Sales" }));
  await ok(c.admin("PATCH", `/employees/${c.employeeId}`, { department: "Sales" }));
  const { companyId } = await db.client.findUniqueOrThrow({ where: { id: cl.id } });
  await db.company.delete({ where: { id: companyId } });
  assert.equal(await db.client.count({ where: { companyId } }), 0);
});

test("a locked payroll is final, and employees then see only their own payslips", async () => {
  const c = await createCompany("d");
  const second = await ok(c.admin("POST", "/employees", {
    firstName: "Other", lastName: "d", workEmail: "other@d.example", password: PASSWORD,
    dateOfJoining: "2025-04-01", annualCtcRupees: 0, basicSalaryRupees: 40000,
  }));
  await ok(c.admin("POST", "/users", { firstName: "H", lastName: "R", email: "hr@d.example", password: PASSWORD, role: "hr" }));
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

test("people replace a password someone else chose, and a reset or switched-off login ends at once", async () => {
  const c = await createCompany("f", { ownPassword: false });
  const staff = client();
  const session = await ok(signIn(staff, "staff@f.example"));
  assert.equal(session.user.mustChangePassword, true);
  const blocked = await staff("GET", "/payslips");
  assert.deepEqual([blocked.status, blocked.json.error.code], [403, "PASSWORD_CHANGE_REQUIRED"]);

  const change = (who: Client, currentPassword: string, newPassword: string) => who("POST", "/auth/change-password", { currentPassword, newPassword });
  assert.equal((await change(staff, "wrong-password", "Own-password-1")).status, 400);
  assert.equal((await change(staff, PASSWORD, "short")).status, 400);
  assert.equal((await change(staff, PASSWORD, PASSWORD)).status, 400);
  assert.equal((await change(client(), PASSWORD, "Own-password-1")).status, 401);
  const changed = await ok(change(staff, PASSWORD, "Own-password-1"));
  assert.equal(changed.user.mustChangePassword, false);
  await ok(staff("GET", "/payslips"));
  assert.equal((await signIn(client(), "staff@f.example")).status, 401, "the first password no longer works");

  const login = `/employees/${c.employeeId}/login`;
  assert.equal((await staff("POST", `${login}/reset-password`)).status, 403);
  assert.equal((await a.admin("POST", `${login}/reset-password`)).status, 404, "another company");
  assert.equal((await a.admin("GET", login)).status, 404);
  const { temporaryPassword } = await ok(c.admin("POST", `${login}/reset-password`));
  assert.match(temporaryPassword, /^\w{4}-\w{4}-\w{4}$/);
  assert.equal((await staff("GET", "/payslips")).status, 401, "signed out");
  assert.equal((await staff("POST", "/auth/refresh")).status, 401);
  await ok(staff("POST", "/auth/login", { email: "staff@f.example", password: temporaryPassword }));
  assert.equal((await staff("GET", "/payslips")).status, 403, "must choose a new one again");
  await ok(change(staff, temporaryPassword, "Own-password-2"));

  await ok(c.admin("PUT", `${login}/active`, { active: false }));
  assert.equal((await staff("GET", "/payslips")).status, 401);
  assert.equal((await staff("POST", "/auth/login", { email: "staff@f.example", password: "Own-password-2" })).status, 401);
  assert.equal((await c.admin("POST", `${login}/reset-password`)).status, 400, "turn it on first");
  assert.equal((await ok(c.admin("PUT", `${login}/active`, { active: true }))).status, "active");
  await ok(staff("POST", "/auth/login", { email: "staff@f.example", password: "Own-password-2" }));

  // HR can help employees, but can't take over an admin.
  const hrUser = await ok(c.admin("POST", "/users", { firstName: "Hr", lastName: "F", email: "hr@f.example", password: PASSWORD, role: "hr" }));
  const hr = client();
  await ok(signIn(hr, "hr@f.example"));
  assert.equal((await hr("GET", "/employees")).status, 403);
  await ok(change(hr, PASSWORD, "Own-password-3"));
  await ok(hr("POST", `${login}/reset-password`));
  const me = (await ok(c.admin("GET", "/auth/me"))).user.id;
  assert.equal((await hr("POST", `/users/${me}/reset-password`)).status, 403);
  assert.equal((await c.admin("PUT", `/users/${me}/active`, { active: false })).status, 400, "nobody can lock themselves out");
  assert.equal((await a.admin("POST", `/users/${hrUser.id}/reset-password`)).status, 404);
  await ok(c.admin("PUT", `/users/${hrUser.id}/active`, { active: false }));
  assert.equal((await hr("GET", "/employees")).status, 401);

  const again = { firstName: "Again", lastName: "F", password: PASSWORD, dateOfJoining: "2026-01-01" };
  assert.equal((await a.admin("POST", "/employees", { ...again, workEmail: "Staff@f.example" })).status, 409, "one login for each email");
  assert.equal((await a.admin("POST", "/users", { ...again, email: "hr@f.example", role: "hr" })).status, 409);
});

test("PAN, PF and ESI numbers are encrypted in the database and hidden in lists", async () => {
  const numbers = { panNumber: "ABCDE1234F", pfNumber: "WBCAL0012345", esiNumber: "4112345678" };
  const updated = await ok(a.admin("PATCH", `/employees/${a.employeeId}`, numbers));
  assert.equal(updated.panNumber, numbers.panNumber);
  const stored = await db.employee.findFirstOrThrow({ where: { publicId: a.employeeId } });
  for (const [field, value] of Object.entries(numbers)) {
    const kept = stored[field as keyof typeof numbers]!;
    assert.ok(kept.startsWith("enc1:") && !kept.includes(value), field);
  }
  const { data } = await ok(a.admin("GET", "/employees"));
  assert.equal(data.find((e: any) => e.id === a.employeeId).panNumber, "••••••234F");
  assert.equal((await ok(a.admin("GET", `/employees/${a.employeeId}`))).panNumber, numbers.panNumber);
  assert.equal((await a.admin("PATCH", `/employees/${a.employeeId}`, { panNumber: "••••••234F" })).status, 400);
  await ok(a.admin("PATCH", `/employees/${a.employeeId}`, { city: "Kolkata" }));
  assert.equal((await ok(a.admin("GET", `/employees/${a.employeeId}`))).panNumber, numbers.panNumber, "untouched by other edits");
  assert.equal((await ok(a.admin("PATCH", `/employees/${a.employeeId}`, { panNumber: "" }))).panNumber, null);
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
  await hire("Nopan", 300000, { workState: "NONE" });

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

test("a company logo and address can be changed only by an admin, for their own company", async () => {
  const png = (side: number) => {
    const file = Buffer.alloc(33);
    file.write("89504e470d0a1a0a0000000d49484452", "hex");
    file.writeUInt32BE(side, 16);
    file.writeUInt32BE(side, 20);
    return `data:image/png;base64,${file.toString("base64")}`;
  };
  const admin = client();
  const register = (companyLogo: unknown, email: string) => admin("POST", "/auth/register", {
    companyName: "Logo Company", companyLogo, adminEmail: email, adminPassword: PASSWORD, adminFirstName: "Admin", adminLastName: "Logo",
  });
  const svg = `data:image/svg+xml;base64,${Buffer.from("<svg onload='alert(1)'/>").toString("base64")}`;
  const fake = `data:image/png;base64,${Buffer.from("<script>alert(1)</script> not a picture").toString("base64")}`;
  for (const bad of [svg, fake, png(5000), "https://evil.example/logo.png", png(64) + "A".repeat(200_000)]) {
    assert.equal((await register(bad, "admin@logo.example")).status, 400);
    assert.equal((await a.admin("PUT", "/company/logo", { logo: bad })).status, 400);
  }
  assert.equal((await ok(register(png(64), "admin@logo.example"))).user.companyLogo, png(64));
  await ok(signIn(admin, "admin@logo.example"));
  assert.equal((await ok(admin("GET", "/auth/me"))).user.companyLogo, png(64));

  await ok(a.admin("PUT", "/company/logo", { logo: png(128) }));
  const logoOf = async (c: Client) => (await ok(c("GET", "/auth/me"))).user.companyLogo;
  assert.equal(await logoOf(a.admin), png(128));
  assert.equal(await logoOf(b.admin), null, "another company's logo is unchanged");

  const staff = client();
  await skipFirstPassword();
  await ok(signIn(staff, "staff@b.example"));
  assert.equal((await staff("PUT", "/company/logo", { logo: null })).status, 403);
  assert.equal((await client()("PUT", "/company/logo", { logo: null })).status, 401);

  await ok(a.admin("PUT", "/company/logo", { logo: null }));
  assert.equal(await logoOf(a.admin), null);

  // The address follows the same rules, and employees need it for their payslips.
  const setAddress = (who: Client, address: unknown) => who("PUT", "/company/address", { address });
  const addressOf = async (c: Client) => (await ok(c("GET", "/auth/me"))).user.companyAddress;
  assert.equal(await addressOf(b.admin), null);
  assert.equal((await ok(setAddress(b.admin, "  12 Park  Street \r\n\n Kolkata 700016 "))).address, "12 Park Street\nKolkata 700016");
  assert.deepEqual([await addressOf(staff), await addressOf(a.admin)], ["12 Park Street\nKolkata 700016", null]);
  for (const bad of ["1\n2\n3\n4\n5", "x".repeat(301), null]) assert.equal((await setAddress(b.admin, bad)).status, 400);
  assert.equal((await setAddress(staff, "x")).status, 403);
  assert.equal((await setAddress(client(), "x")).status, 401);
  assert.equal((await ok(setAddress(b.admin, " \n "))).address, null);
});
