/**
 * Security tests: roles, company isolation and sign-in, through the real API and database.
 *
 * They use a separate `payroll_test` schema, which is wiped at the start of every run.
 * Set TEST_DATABASE_URL to use another database; its schema name must end in "_test".
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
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

async function createCompany(key: string) {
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
  const component = (await ok(admin("POST", "/salary-structure/components", {
    name: "Basic", code: "BASIC", type: "earning", calculationType: "pct_of_ctc", defaultValue: 50,
  }))).data;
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
  for (const path of ["/users", "/employees", "/payroll/runs", "/salary-structure/components", "/departments"]) {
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
  const pf = (await ok(b.admin("POST", "/salary-structure/components", {
    name: "PF", code: "PF", type: "deduction", calculationType: "statutory_pf", defaultValue: 0,
  }))).data;
  const create = (...ids: string[]) =>
    b.admin("POST", "/salary-structure/structures", { name: "PF test", components: ids.map((id) => ({ salaryComponentId: id })) });
  assert.equal((await create(pf.id)).status, 400);
  assert.equal((await create(b.componentId, pf.id)).status, 201);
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
