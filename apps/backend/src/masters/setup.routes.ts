import type { Prisma } from "@prisma/client";
import type { Router } from "express";
import { z } from "zod";
import { currentUser } from "../common/context/request-context.js";
import type { DbClient } from "../common/database/prisma.js";
import { withTenant } from "../common/database/prisma.js";
import { toIsoDate } from "../common/format.js";
import { createProtectedRouter } from "../common/http/protected-router.js";
import { requirePermission } from "../common/middleware/permission.middleware.js";
import type { Env } from "../config/env.js";
import { nextEmployeeCode } from "../employees/employee-code.js";
import { MASTERS_READERS } from "./access.js";

const setupSchema = z.object({
  /** 0 is Sunday, 6 is Saturday. */
  daysOff: z.array(z.number().int().min(0).max(6)).max(6, "Leave at least one working day").transform((days) => [...new Set(days)].sort()),
  alternateSaturdaysOff: z.boolean(),
  employeeCodePrefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9/_-]{0,10}$/, "Use up to 10 letters, digits, or - _ /"),
  employeeCodeDigits: z.number().int().min(1).max(6),
  /** Null turns attendance off. What was recorded is kept. */
  attendanceFrom: z.string().date().nullable(),
}).partial();

const SELECT = {
  daysOff: true, alternateSaturdaysOff: true, employeeCodePrefix: true, employeeCodeDigits: true, attendanceFrom: true,
} satisfies Prisma.CompanySelect;

/** How the company works: its week, its employee codes and whether it uses attendance. */
export function createSetupRouter(db: DbClient, env: Env): Router {
  const router = createProtectedRouter(db, env, MASTERS_READERS);

  const read = async (tx: Prisma.TransactionClient, companyId: bigint) => {
    const setup = await tx.company.findUniqueOrThrow({ where: { id: companyId }, select: SELECT });
    return {
      ...setup,
      attendanceFrom: setup.attendanceFrom && toIsoDate(setup.attendanceFrom),
      nextEmployeeCode: await nextEmployeeCode(tx, companyId),
    };
  };

  router.get("/", async (_req, res) => {
    const { companyId } = currentUser();
    res.json(await withTenant(db, companyId, (tx) => read(tx, companyId)));
  });

  router.patch("/", requirePermission("masters.manage"), async (req, res) => {
    const { companyId, userId } = currentUser();
    const { attendanceFrom, ...rest } = setupSchema.parse(req.body);
    const data = { ...rest, ...(attendanceFrom !== undefined && { attendanceFrom: attendanceFrom && new Date(attendanceFrom) }) };
    const setup = await withTenant(db, companyId, async (tx) => {
      const before = await read(tx, companyId);
      await tx.company.update({ where: { id: companyId }, data, select: { id: true } });
      const after = await read(tx, companyId);
      await tx.auditLog.create({
        data: { companyId, actorId: userId, action: "company.setup", entityType: "company", entityId: companyId.toString(), before, after },
      });
      return after;
    });
    res.json(setup);
  });

  return router;
}
