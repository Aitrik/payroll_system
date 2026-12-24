import type { Router } from "express";
import type { DbClient } from "../common/database/prisma.js";
import { createProtectedRouter } from "../common/http/protected-router.js";
import type { Env } from "../config/env.js";
import { EmployeesController } from "./employees.controller.js";
import { EmployeesRepository } from "./employees.repository.js";

export function createEmployeesRouter(db: DbClient, env: Env): Router {
  // Records include salaries and PAN numbers.
  const router = createProtectedRouter(env, "company_admin", "hr");
  const controller = new EmployeesController(new EmployeesRepository(db));

  router.get("/", controller.list);
  router.get("/:id", controller.getOne);
  router.post("/", controller.create);
  router.patch("/:id", controller.update);

  return router;
}
