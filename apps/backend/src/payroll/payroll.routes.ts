import { Router } from "express";
import type { DbClient } from "../common/database/prisma.js";
import type { Env } from "../config/env.js";
import { createAuthMiddleware } from "../common/middleware/auth.middleware.js";
import { createTenantMiddleware } from "../common/middleware/tenant.middleware.js";
import { PayrollRepository } from "./payroll.repository.js";
import { PayrollController } from "./payroll.controller.js";

export function createPayrollRouter(db: DbClient, env: Env): Router {
  const router = Router();
  const authMiddleware = createAuthMiddleware(env);
  const tenantMiddleware = createTenantMiddleware(db);
  const controller = new PayrollController(new PayrollRepository(db));

  router.use(authMiddleware, tenantMiddleware);
  router.get("/runs", controller.list);
  router.get("/runs/:id", controller.getOne);
  router.post("/runs", controller.generate);
  router.delete("/runs/:id", controller.deleteRun);

  return router;
}
