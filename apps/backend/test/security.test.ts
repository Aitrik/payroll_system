/** Security tests: who can reach which data, through the real API and database. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { withTenant } from "../src/common/database/prisma.js";
import { ok, PASSWORD, signIn, startApp, type Client } from "./harness.js";

const { db, client, skipFirstPassword, createCompany } = startApp("payroll_test", async () => {
  [a, b] = await Promise.all([createCompany("a"), createCompany("b")]);
});
let a: Awaited<ReturnType<typeof createCompany>>;
let b: Awaited<ReturnType<typeof createCompany>>;

test("every route rejects visitors who are not signed in", async () => {
  for (const path of ["/users", "/employees", "/payroll/runs", "/salary-structure/components", "/departments",
    "/clients", "/projects", "/domains", "/vms", "/payslips", "/roles", "/setup", "/designations", "/work-locations", "/holidays",
    "/leave-types", "/attendance", "/attendance/me", "/employees/names"]) {
    assert.equal((await client()("GET", path)).status, 401, path);
  }
});

test("employees cannot read or change company data", async () => {
  const staff = client();
  await ok(signIn(staff, "staff@a.example"));
  const run = (await ok(a.admin("POST", "/payroll/runs", { financialYear: "2026-2027", period: "202611" }))).data;
  const attempts: [string, string, unknown?][] = [
    ["GET", "/users"],
    ["POST", "/users", { firstName: "X", lastName: "Y", email: "x@a.example", password: PASSWORD, roleId: a.hrRoleId }],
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
    ["GET", "/roles"],
    ["GET", "/setup"],
    ["PATCH", "/setup", {}],
    ["GET", "/designations"],
    ["GET", "/holidays"],
    ["POST", "/holidays", { name: "X", date: "2026-12-25" }],
    ["GET", "/attendance?from=2026-12-01&to=2026-12-01"],
    ["PUT", "/attendance", {}],
    ["GET", "/employees/names"],
    ["GET", `/employees/${a.employeeId}/login`],
  ];
  for (const [method, path, body] of attempts) {
    assert.equal((await staff(method, path, body)).status, 403, `${method} ${path}`);
  }
  assert.equal((await staff("GET", "/auth/me")).status, 200);
  assert.equal((await a.admin("GET", `/payroll/runs/${run.id}`)).status, 200, "the run must still exist");
});

test("HR can run payroll but cannot manage portal users", async () => {
  await ok(a.admin("POST", "/users", { firstName: "H", lastName: "R", email: "HR@a.example", password: PASSWORD, roleId: a.hrRoleId }));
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
  await ok(a.admin("POST", "/users", { firstName: "H", lastName: "R", email: "hr2@a.example", password: PASSWORD, roleId: a.hrRoleId }));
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
