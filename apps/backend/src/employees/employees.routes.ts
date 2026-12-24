import type { Router } from "express";
import type { DbClient } from "../common/database/prisma.js";
import { createProtectedRouter } from "../common/http/protected-router.js";
import { getFieldEncryptionKeyBuffer, type Env } from "../config/env.js";
import { LoginsRepository } from "../users/logins.js";
import { EmployeesController } from "./employees.controller.js";
import { EmployeesRepository } from "./employees.repository.js";

export function createEmployeesRouter(db: DbClient, env: Env): Router {
  // Records include salaries and PAN numbers.
  const router = createProtectedRouter(db, env, "company_admin", "hr");
  const controller = new EmployeesController(new EmployeesRepository(db, getFieldEncryptionKeyBuffer(env)), new LoginsRepository(db));

  router.get("/", controller.list);
  router.get("/:id", controller.getOne);
  router.post("/", controller.create);
  router.patch("/:id", controller.update);
  router.get("/:id/login", controller.login);
  router.post("/:id/login/reset-password", controller.resetPassword);
  router.put("/:id/login/active", controller.setLoginActive);

  return router;
}
