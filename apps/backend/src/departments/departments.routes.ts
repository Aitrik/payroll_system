import type { Router } from "express";
import type { DbClient } from "../common/database/prisma.js";
import { createProtectedRouter } from "../common/http/protected-router.js";
import type { Env } from "../config/env.js";
import { DepartmentsController } from "./departments.controller.js";
import { DepartmentsRepository } from "./departments.repository.js";

export function createDepartmentsRouter(db: DbClient, env: Env): Router {
  const router = createProtectedRouter(db, env, "company_admin", "hr");
  const controller = new DepartmentsController(new DepartmentsRepository(db));

  router.get("/", controller.list);
  router.post("/", controller.create);
  router.patch("/:id", controller.rename);
  router.delete("/:id", controller.remove);

  return router;
}
