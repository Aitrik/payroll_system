import type { Router } from "express";
import type { DbClient } from "../common/database/prisma.js";
import { createProtectedRouter } from "../common/http/protected-router.js";
import { requirePermission } from "../common/middleware/permission.middleware.js";
import { rateLimits } from "../common/middleware/rate-limit.middleware.js";
import { getFieldEncryptionKeyBuffer, type Env } from "../config/env.js";
import { LoginsRepository } from "../users/logins.js";
import { EmployeesController } from "./employees.controller.js";
import { EmployeesRepository } from "./employees.repository.js";

export function createEmployeesRouter(db: DbClient, env: Env): Router {
  const router = createProtectedRouter(db, env, ["employees.view", "business.manage"]);
  const [view, manage, logins] = [requirePermission("employees.view"), requirePermission("employees.manage"), requirePermission("logins.manage")];
  const controller = new EmployeesController(new EmployeesRepository(db, getFieldEncryptionKeyBuffer(env)), new LoginsRepository(db));

  // For choosing a project's lead. Names only.
  router.get("/names", controller.names);
  router.get("/", view, controller.list);
  router.get("/:id", view, controller.getOne);
  router.post("/", manage, controller.create);
  router.patch("/:id", manage, controller.update);
  router.get("/:id/login", view, controller.login);
  router.post("/:id/login/reset-password", logins, rateLimits(env).resetPassword, controller.resetPassword);
  router.put("/:id/login/active", logins, controller.setLoginActive);

  return router;
}
