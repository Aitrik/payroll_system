/**
 * Runs the real API against a real database, in a schema of its own that is wiped first.
 * Each test file uses another schema, so they can run at the same time.
 * Set TEST_DATABASE_URL to use another database, and TEST_LOG=error to see what the server reports.
 */
import { after, before } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { config } from "dotenv";
import { PrismaClient } from "@prisma/client";
import { createApp } from "../src/app.js";
import { loadEnv, type Env } from "../src/config/env.js";
import { createLogger, setLogger } from "../src/common/logger.js";

export const backendDir = resolve(import.meta.dirname, "..");
config({ path: resolve(backendDir, "../../.env") });
config({ path: resolve(backendDir, ".env") });

export const PASSWORD = "Test-password-1";
const run = promisify(execFile);

function databaseUrl(schema: string): string {
  if (process.env.NODE_ENV === "production") throw new Error("Tests must not run in production");
  if (!/^[a-z_]+_test$/.test(schema)) throw new Error('The test schema must end in "_test", because it is wiped');
  const url = new URL(process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL ?? "");
  url.searchParams.set("schema", schema);
  return url.toString();
}

async function migrate(url: string): Promise<void> {
  const prisma = resolve(backendDir, "../../node_modules/prisma/build/index.js");
  for (let attempt = 1; ; attempt++) {
    try {
      await run(process.execPath, [prisma, "migrate", "deploy"], { cwd: backendDir, env: { ...process.env, DATABASE_URL: url } });
      return;
    } catch (error) {
      // Prisma lets one migration run at a time, and gives up when it waits for another test file.
      if (attempt === 6 || !/advisory lock|concurrently updated/.test(String((error as { stderr?: string }).stderr))) throw error;
    }
  }
}

export type Client = (method: string, path: string, body?: unknown) => Promise<{ status: number; json: any; location: string | null }>;

export async function ok(result: ReturnType<Client>) {
  const res = await result;
  assert.ok(res.status < 300, `expected success, got ${res.status} ${JSON.stringify(res.json)}`);
  return res.json;
}

export const signIn = (c: Client, email: string, extra = {}) => c("POST", "/auth/login", { email, password: PASSWORD, ...extra });

/** Starts the app before the tests of one file, and stops it afterwards. */
export function startApp(schema: string, setUp: () => Promise<void>, settings: Partial<Env> = {}) {
  const url = databaseUrl(schema);
  const db = new PrismaClient({ datasources: { db: { url } }, log: [] });
  let server: Server;
  let baseUrl: string;

  before(async () => {
    await db.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await migrate(url);
    const env = {
      ...loadEnv(), NODE_ENV: "test" as const, AUTH_RATE_LIMIT_MAX: 1000, AUTH_LOCKOUT_THRESHOLD: 3,
      RATE_LIMIT_PER_ADDRESS: 100_000, RATE_LIMIT_PER_PERSON: 100_000, RATE_LIMIT_NEW_COMPANIES: 1000, TRUST_PROXY: 0,
      GOOGLE_CLIENT_ID: "test-client", GOOGLE_CLIENT_SECRET: "test-secret", FRONTEND_URL: "http://frontend.test", ...settings,
    };
    setLogger(createLogger({ ...env, LOG_LEVEL: process.env.TEST_LOG ?? "silent" }));
    server = createApp(env, db).listen(0);
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await setUp();
  });
  after(async () => {
    server?.close();
    await db.$disconnect();
  });

  /** A browser of its own, with its own cookies. */
  function client(headers: Record<string, string> = {}): Client {
    const jar = new Map<string, string>();
    return async (method, path, body) => {
      const res = await fetch(baseUrl + path, {
        method,
        redirect: "manual",
        headers: { ...headers, "Content-Type": "application/json", cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") },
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

  /** Lets everyone added so far use the app with the password they were given. */
  const skipFirstPassword = () => db.user.updateMany({ where: { NOT: { email: { endsWith: "@f.example" } } }, data: { mustChangePassword: false } });

  /** The ID of one of the company's roles, by name. */
  const roleId = async (admin: Client, name: string): Promise<string> =>
    (await ok(admin("GET", "/roles"))).data.find((r: any) => r.name === name).id;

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
    return {
      admin, email, employeeId: employee.id as string, componentId: component.id as string, structureId: structure.id as string,
      hrRoleId: await roleId(admin, "HR"),
    };
  }

  return { db, client, skipFirstPassword, roleId, createCompany };
}
