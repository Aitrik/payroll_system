import type { SessionPermission } from "@payroll/shared";
import { Router } from "express";
import type { Env } from "../../config/env.js";
import type { DbClient } from "../database/prisma.js";
import { createAuthMiddleware, requireOwnPassword } from "../middleware/auth.middleware.js";
import { requirePermission } from "../middleware/permission.middleware.js";
import { rateLimits } from "../middleware/rate-limit.middleware.js";

/**
 * A router only signed-in people can use, with at least one of these permissions.
 * "everyone" is for routes that are about the person's own records, or that check each route themselves.
 */
export function createProtectedRouter(db: DbClient, env: Env, access: readonly SessionPermission[] | "everyone"): Router {
  const router = Router();
  router.use(createAuthMiddleware(db, env), rateLimits(env).person, requireOwnPassword);
  if (access !== "everyone") router.use(requirePermission(...access));
  return router;
}
