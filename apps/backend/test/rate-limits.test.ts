/** Security tests: too many requests are answered with 429, through the real API and database. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { ok, PASSWORD, signIn, startApp, type Client } from "./harness.js";

// The tests run in this order, and each uses up a limit the later ones don't need.
const LIMITS = { RATE_LIMIT_PER_PERSON: 40, RATE_LIMIT_PER_ADDRESS: 250, AUTH_RATE_LIMIT_MAX: 5, RATE_LIMIT_NEW_COMPANIES: 2, AUTH_LOCKOUT_THRESHOLD: 100 };
const { client, createCompany } = startApp("payroll_limits_test", async () => {
  a = await createCompany("a");
}, LIMITS);
let a: Awaited<ReturnType<typeof createCompany>>;

/** Sends the same request until it is refused, and says after how many. */
async function untilRefused(c: Client, most: number, ...request: Parameters<Client>) {
  for (let sent = 0; sent <= most; sent++) {
    const { status, json } = await c(...request);
    if (status !== 429) continue;
    assert.equal(json.error.code, "RATE_LIMITED");
    assert.match(json.error.message, /^Too many requests\. Try again in \d+ (second|minute)s?\.$/);
    return sent;
  }
  assert.fail(`${most} requests were all let through`);
}

test("one person can't send too much, and colleagues at the same address aren't affected", async () => {
  const staff = client();
  await ok(signIn(staff, "staff@a.example"));
  // The limit counts across pages, not for each one.
  for (let i = 0; i < 10; i++) await ok(staff("GET", "/auth/me"));
  assert.equal(await untilRefused(staff, 40, "GET", "/payslips"), 30);
  assert.equal((await staff("GET", "/auth/me")).status, 429);
  await ok(a.admin("GET", "/auth/me"));
});

test("wrong sign-ins from one address are stopped, right ones don't count", async () => {
  for (let i = 0; i < 8; i++) await ok(signIn(client(), "staff@a.example"));
  const guess = (n: number) => client()("POST", "/auth/login", { email: `nobody${n}@a.example`, password: "wrong" });
  for (let i = 0; i < 5; i++) assert.equal((await guess(i)).status, 401);
  assert.equal((await guess(6)).status, 429, "also for another account each time");
  assert.equal((await signIn(client(), "staff@a.example")).status, 429);
  await ok(a.admin("GET", "/auth/me"));
});

test("one address can't create many companies", async () => {
  const register = (n: number) => client()("POST", "/auth/register", {
    companyName: `N${n}`, adminEmail: `n${n}@n.example`, adminPassword: PASSWORD, adminFirstName: "N", adminLastName: "N",
  });
  assert.equal((await register(1)).status, 201);
  assert.equal((await register(2)).status, 429);
});

test("one address can't flood the server, signed in or not, even by making up addresses", async () => {
  let sent = 0;
  const flood = async () => (await client({ "X-Forwarded-For": `10.0.0.${sent++ % 250}` })("GET", "/employees")).status;
  const answers: number[] = [];
  for (let round = 0; round < 6; round++) answers.push(...(await Promise.all(Array.from({ length: 50 }, flood))));
  assert.deepEqual([...new Set(answers)].sort(), [401, 429]);
  assert.equal((await a.admin("GET", "/employees")).status, 429);
  assert.equal((await client()("POST", "/no-such-page")).status, 429);
  assert.equal((await client()("GET", "/health")).status, 200, "hosts check this to see if the server is alive");
});
