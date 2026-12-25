/** Security tests: signing in, passwords and logins, through the real API and database. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { authenticator } from "otplib";
import { ok, PASSWORD, signIn, startApp, type Client } from "./harness.js";

const { db, client, createCompany } = startApp("payroll_sign_in_test", async () => {
  [a, b] = await Promise.all([createCompany("a"), createCompany("b")]);
});
let a: Awaited<ReturnType<typeof createCompany>>;
let b: Awaited<ReturnType<typeof createCompany>>;

test("deactivated users cannot sign in, stay signed in or reactivate themselves", async () => {
  const email = "left@a.example";
  await ok(a.admin("POST", "/users", { firstName: "L", lastName: "L", email, password: PASSWORD, roleId: a.hrRoleId }));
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
  await ok(a.admin("POST", "/users", { firstName: "L", lastName: "L", email, password: PASSWORD, roleId: a.hrRoleId }));
  for (let i = 0; i < 3; i++) await client()("POST", "/auth/login", { email, password: "wrong" });
  assert.equal((await signIn(client(), email)).status, 401);
  await db.user.updateMany({ where: { email }, data: { lockedUntil: new Date(0) } });
  await ok(signIn(client(), email));
  assert.equal((await db.user.findFirstOrThrow({ where: { email } })).status, "active");
});

test("many guesses at once can't get past the lock", async () => {
  const email = "burst@a.example";
  await ok(a.admin("POST", "/users", { firstName: "B", lastName: "B", email, password: PASSWORD, roleId: a.hrRoleId }));
  const guesses = await Promise.all(Array.from({ length: 8 }, () => client()("POST", "/auth/login", { email, password: "wrong" })));
  const tried = guesses.filter((g) => /Invalid email/.test(g.json.error.message)).length;
  assert.equal(tried, 3, "the others are refused before their password is looked at");
  assert.equal((await signIn(client(), email)).status, 401);

  // Once the lock is over, one mistake doesn't lock it again.
  await db.user.updateMany({ where: { email }, data: { lockedUntil: new Date(0) } });
  assert.equal((await client()("POST", "/auth/login", { email, password: "wrong" })).status, 401);
  await ok(signIn(client(), email));
});

test("wrong two-step codes lock the account too, and leaving the code out doesn't start the count again", async () => {
  const email = "codes@a.example";
  await ok(a.admin("POST", "/users", { firstName: "C", lastName: "C", email, password: PASSWORD, roleId: a.hrRoleId }));
  await db.user.updateMany({ where: { email }, data: { mustChangePassword: false } });
  const user = client();
  await ok(signIn(user, email));
  const { secret } = await ok(user("POST", "/auth/mfa/enroll"));
  await ok(user("POST", "/auth/mfa/verify", { totpCode: authenticator.generate(secret) }));

  const right = () => signIn(client(), email, { totpCode: authenticator.generate(secret) });
  const wrong = async () => (await signIn(client(), email, { totpCode: "000000" })).status;
  const missing = async () => (await signIn(client(), email)).status;
  for (let i = 0; i < 5; i++) assert.equal(await missing(), 400, "asking for the code never locks anyone");
  assert.deepEqual([await wrong(), await missing(), await wrong(), await missing(), await wrong()], [401, 400, 401, 400, 401]);
  assert.equal((await right()).status, 401, "locked");
  await db.user.updateMany({ where: { email }, data: { lockedUntil: new Date(0) } });
  await ok(right());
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
  const hrUser = await ok(c.admin("POST", "/users", { firstName: "Hr", lastName: "F", email: "hr@f.example", password: PASSWORD, roleId: c.hrRoleId }));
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
  assert.equal((await a.admin("POST", "/users", { ...again, email: "hr@f.example", roleId: a.hrRoleId })).status, 409);
});
