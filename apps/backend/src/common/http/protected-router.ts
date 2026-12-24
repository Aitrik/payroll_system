import { Router } from "express";
import type { UserRole } from "@prisma/client";
import type { Env } from "../../config/env.js";
import type { DbClient } from "../database/prisma.js";
import { createAuthMiddleware, requireOwnPassword } from "../middleware/auth.middleware.js";
import { requireRoles } from "../middleware/rbac.middleware.js";

/** A router only signed-in users with one of these roles can use. */
export function createProtectedRouter(db: DbClient, env: Env, ...roles: UserRole[]): Router {
  const router = Router();
  router.use(createAuthMiddleware(db, env), requireOwnPassword, requireRoles(...roles));
  return router;
}
