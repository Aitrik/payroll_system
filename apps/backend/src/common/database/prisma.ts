import { PrismaClient } from "@prisma/client";
import type { Env } from "../../config/env.js";

declare global {
  // eslint-disable-next-line no-var
  var __prisma: PrismaClient | undefined;
}

export function createPrismaClient(_env: Env): PrismaClient {
  const client =
    globalThis.__prisma ??
    new PrismaClient({
      log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    });

  if (process.env.NODE_ENV !== "production") {
    globalThis.__prisma = client;
  }

  return client;
}

export type DbClient = PrismaClient;

/**
 * Runs company-scoped work as the restricted payroll_app role, so row-level security
 * applies even though the login itself bypasses it. Both settings end with the transaction.
 */
export async function withTenant<T>(
  db: DbClient,
  companyId: bigint,
  fn: (tx: DbClient) => Promise<T>,
  /** Only for work that can take longer than the usual 5 seconds, such as a payroll run. */
  timeout?: number,
): Promise<T> {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_company_id', ${companyId.toString()}, true), set_config('role', 'payroll_app', true)`;
    return fn(tx as DbClient);
  }, { timeout });
}

/**
 * Runs as the login role, which sees every company. Only for sign-in and registration,
 * before the company is known. Never use in company-scoped handlers.
 */
export async function withBypassRls<T>(db: DbClient, fn: (tx: DbClient) => Promise<T>): Promise<T> {
  return db.$transaction(async (tx) => fn(tx as DbClient));
}
