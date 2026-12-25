import type { Router } from "express";
import type { DbClient } from "../common/database/prisma.js";
import { createProtectedRouter } from "../common/http/protected-router.js";
import { requirePermission } from "../common/middleware/permission.middleware.js";
import { MASTERS_READERS } from "../masters/access.js";
import type { Env } from "../config/env.js";
import { DepartmentsController } from "./departments.controller.js";
import { DepartmentsRepository } from "./departments.repository.js";

export function createDepartmentsRouter(db: DbClient, env: Env): Router {
  const router = createProtectedRouter(db, env, MASTERS_READERS);
  const controller = new DepartmentsController(new DepartmentsRepository(db));
  const manage = requirePermission("masters.manage");

  router.get("/", controller.list);
  router.post("/", manage, controller.create);
  router.patch("/:id", manage, controller.rename);
  router.delete("/:id", manage, controller.remove);

  return router;
}
