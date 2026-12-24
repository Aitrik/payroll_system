import type { Router } from "express";
import type { DbClient } from "../common/database/prisma.js";
import { createProtectedRouter } from "../common/http/protected-router.js";
import type { Env } from "../config/env.js";
import { UsersController } from "./users.controller.js";
import { UsersRepository } from "./users.repository.js";

export function createUsersRouter(db: DbClient, env: Env): Router {
  // Only admins manage portal users: this route can create other admins.
  const router = createProtectedRouter(env, "company_admin");
  const controller = new UsersController(new UsersRepository(db));

  router.get("/", controller.list);
  router.post("/", controller.create);

  return router;
}
