import type { Prisma } from "@prisma/client";
import type { DbClient } from "../database/prisma.js";
import { withTenant } from "../database/prisma.js";
import { getRequestContext } from "../context/request-context.js";

export interface AuditEntry {
  companyId: bigint;
  actorId?: bigint;
  action: string;
  entityType: string;
  entityId?: string;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
  ipAddress?: string;
}

export async function writeAuditLog(db: DbClient, entry: AuditEntry): Promise<void> {
  await withTenant(db, entry.companyId, async (tx) => {
    await tx.auditLog.create({
      data: {
        companyId: entry.companyId,
        actorId: entry.actorId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        before: entry.before,
        after: entry.after,
        ipAddress: entry.ipAddress,
      },
    });
  });
}

export async function writeAuditFromContext(
  db: DbClient,
  action: string,
  entityType: string,
  entityId?: string,
  before?: Prisma.InputJsonValue,
  after?: Prisma.InputJsonValue,
): Promise<void> {
  const ctx = getRequestContext();
  if (!ctx?.companyId) {
    return;
  }

  await writeAuditLog(db, {
    companyId: ctx.companyId,
    actorId: ctx.userId,
    action,
    entityType,
    entityId,
    before,
    after,
    ipAddress: ctx.ipAddress,
  });
}
