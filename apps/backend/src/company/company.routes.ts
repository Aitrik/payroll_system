import type { Prisma } from "@prisma/client";
import type { Router } from "express";
import { z } from "zod";
import { currentUser } from "../common/context/request-context.js";
import type { DbClient } from "../common/database/prisma.js";
import { withTenant } from "../common/database/prisma.js";
import { createProtectedRouter } from "../common/http/protected-router.js";
import type { Env } from "../config/env.js";
import { logoSchema } from "./logo.js";

const logoBody = z.object({ logo: logoSchema.nullable() });

const tidyLines = (text: string) => text.split(/\r?\n/).map((line) => line.trim().replace(/\s+/g, " ")).filter(Boolean).join("\n");
/** An empty address removes it. */
const addressBody = z.object({
  address: z.string().max(1000).transform(tidyLines).pipe(
    z.string().max(300, "Use at most 300 characters").refine((v) => v.split("\n").length <= 4, "Use at most 4 lines"),
  ),
});

/** The company's own details. Everyone reads them with their session, from /auth/me. */
export function createCompanyRouter(db: DbClient, env: Env): Router {
  const router = createProtectedRouter(db, env, ["settings.manage"]);

  const save = (data: Prisma.CompanyUpdateInput, action: string) => {
    const { companyId, userId } = currentUser();
    return withTenant(db, companyId, async (tx) => {
      await tx.company.update({ where: { id: companyId }, data, select: { id: true } });
      await tx.auditLog.create({
        data: { companyId, actorId: userId, action, entityType: "company", entityId: companyId.toString() },
      });
    });
  };

  router.put("/logo", async (req, res) => {
    const { logo } = logoBody.parse(req.body);
    await save({ logo }, logo ? "company.logo_changed" : "company.logo_removed");
    res.json({ logo });
  });

  router.put("/address", async (req, res) => {
    const address = addressBody.parse(req.body).address || null;
    await save({ address }, address ? "company.address_changed" : "company.address_removed");
    res.json({ address });
  });

  return router;
}
