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

export async function setTenantSession(db: DbClient, companyId: bigint): Promise<void> {
  await db.$executeRaw`SELECT set_config('app.current_company_id', ${companyId.toString()}, true)`;
}

export async function withTenant<T>(
  db: DbClient,
  companyId: bigint,
  fn: (tx: DbClient) => Promise<T>,
): Promise<T> {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_company_id', ${companyId.toString()}, true)`;
    return fn(tx as DbClient);
  });
}

/** Used for login/register before tenant context exists. Never use in tenant-scoped handlers. */
export async function withBypassRls<T>(db: DbClient, fn: (tx: DbClient) => Promise<T>): Promise<T> {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.bypass_rls', 'true', true)`;
    return fn(tx as DbClient);
  });
}
