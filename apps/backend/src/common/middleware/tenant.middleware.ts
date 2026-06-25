import type { NextFunction, Request, Response } from "express";
import type { DbClient } from "../database/prisma.js";
import { setTenantSession } from "../database/prisma.js";
import { requireRequestContext, requestContext } from "../context/request-context.js";
import { ForbiddenError } from "../errors/app-error.js";

export function createTenantMiddleware(db: DbClient) {
  return async (_req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const ctx = requireRequestContext();
    if (!ctx.companyId) {
      throw new ForbiddenError("Tenant context is required");
    }

    await setTenantSession(db, ctx.companyId);
    next();
  };
}

export function enrichRequestContext(fields: {
  userId?: bigint;
  companyId?: bigint;
  roles?: string[];
}): void {
  const ctx = requestContext.getStore();
  if (!ctx) return;
  if (fields.userId !== undefined) ctx.userId = fields.userId;
  if (fields.companyId !== undefined) ctx.companyId = fields.companyId;
  if (fields.roles !== undefined) ctx.roles = fields.roles;
}
