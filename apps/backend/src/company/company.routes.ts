import type { Router } from "express";
import { z } from "zod";
import { currentUser } from "../common/context/request-context.js";
import type { DbClient } from "../common/database/prisma.js";
import { withTenant } from "../common/database/prisma.js";
import { createProtectedRouter } from "../common/http/protected-router.js";
import type { Env } from "../config/env.js";
import { logoSchema } from "./logo.js";

const bodySchema = z.object({ logo: logoSchema.nullable() });

/** The company's own details. Everyone reads them with their session, from /auth/me. */
export function createCompanyRouter(db: DbClient, env: Env): Router {
  const router = createProtectedRouter(db, env, "company_admin");

  router.put("/logo", async (req, res) => {
    const { companyId, userId } = currentUser();
    const { logo } = bodySchema.parse(req.body);
    await withTenant(db, companyId, async (tx) => {
      await tx.company.update({ where: { id: companyId }, data: { logo }, select: { id: true } });
      await tx.auditLog.create({
        data: { companyId, actorId: userId, action: logo ? "company.logo_changed" : "company.logo_removed", entityType: "company", entityId: companyId.toString() },
      });
    });
    res.json({ logo });
  });

  return router;
}
