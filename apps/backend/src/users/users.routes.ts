import type { Router } from "express";
import type { DbClient } from "../common/database/prisma.js";
import { createProtectedRouter } from "../common/http/protected-router.js";
import { rateLimits } from "../common/middleware/rate-limit.middleware.js";
import type { Env } from "../config/env.js";
import { LoginsRepository } from "./logins.js";
import { UsersController } from "./users.controller.js";
import { UsersRepository } from "./users.repository.js";

export function createUsersRouter(db: DbClient, env: Env): Router {
  // Only admins manage portal users: this route can create other admins.
  const router = createProtectedRouter(db, env, ["access.manage"]);
  const controller = new UsersController(new UsersRepository(db), new LoginsRepository(db));

  router.get("/", controller.list);
  router.post("/", controller.create);
  router.post("/:id/reset-password", rateLimits(env).resetPassword, controller.resetPassword);
  router.put("/:id/active", controller.setActive);
  router.put("/:id/role", controller.setRole);

  return router;
}
