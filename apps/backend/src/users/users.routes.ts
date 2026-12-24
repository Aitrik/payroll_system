import type { Router } from "express";
import type { DbClient } from "../common/database/prisma.js";
import { createProtectedRouter } from "../common/http/protected-router.js";
import type { Env } from "../config/env.js";
import { LoginsRepository } from "./logins.js";
import { UsersController } from "./users.controller.js";
import { UsersRepository } from "./users.repository.js";

export function createUsersRouter(db: DbClient, env: Env): Router {
  // Only admins manage portal users: this route can create other admins.
  const router = createProtectedRouter(db, env, "company_admin");
  const controller = new UsersController(new UsersRepository(db), new LoginsRepository(db));

  router.get("/", controller.list);
  router.post("/", controller.create);
  router.post("/:id/reset-password", controller.resetPassword);
  router.put("/:id/active", controller.setActive);

  return router;
}
