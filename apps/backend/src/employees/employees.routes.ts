import { Router } from "express";
import type { DbClient } from "../common/database/prisma.js";
import type { Env } from "../config/env.js";
import { createAuthMiddleware } from "../common/middleware/auth.middleware.js";
import { createTenantMiddleware } from "../common/middleware/tenant.middleware.js";
import { EmployeesRepository } from "./employees.repository.js";
import { EmployeesController } from "./employees.controller.js";

export function createEmployeesRouter(db: DbClient, env: Env): Router {
  const router = Router();
  const authMiddleware = createAuthMiddleware(env);
  const tenantMiddleware = createTenantMiddleware(db);
  const controller = new EmployeesController(new EmployeesRepository(db));

  router.use(authMiddleware, tenantMiddleware);
  router.get("/", controller.list);
  router.get("/:id", controller.getOne);
  router.post("/", controller.create);
  router.patch("/:id", controller.update);

  return router;
}
