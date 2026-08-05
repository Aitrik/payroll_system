import { Router } from "express";
import type { DbClient } from "../common/database/prisma.js";
import type { Env } from "../config/env.js";
import { createAuthMiddleware } from "../common/middleware/auth.middleware.js";
import { createTenantMiddleware } from "../common/middleware/tenant.middleware.js";
import { SalaryStructureRepository } from "./salary-structure.repository.js";
import { SalaryStructureController } from "./salary-structure.controller.js";

export function createSalaryStructureRouter(db: DbClient, env: Env): Router {
  const router = Router();
  const authMiddleware = createAuthMiddleware(env);
  const tenantMiddleware = createTenantMiddleware(db);
  const controller = new SalaryStructureController(new SalaryStructureRepository(db));

  router.use(authMiddleware, tenantMiddleware);

  router.get("/components", controller.listComponents);
  router.post("/components", controller.createComponent);
  router.put("/components/:id", controller.updateComponent);

  router.get("/structures", controller.listStructures);
  router.get("/structures/:id", controller.getStructure);
  router.post("/structures", controller.createStructure);
  router.put("/structures/:id", controller.updateStructure);

  router.get("/assignments", controller.listAssignments);
  router.post("/assignments", controller.assignSalary);

  return router;
}
