import { Router } from "express";
import type { AuthController } from "./auth.controller.js";
import type { Env } from "../config/env.js";
import type { DbClient } from "../common/database/prisma.js";
import { createAuthMiddleware } from "../common/middleware/auth.middleware.js";
import { rateLimits } from "../common/middleware/rate-limit.middleware.js";
import { createGoogleOAuthHandlers } from "./google.oauth.js";
import type { AuthService } from "./auth.service.js";

export function createAuthRouter(controller: AuthController, env: Env, db: DbClient, authService: AuthService): Router {
  const router = Router();

  const limits = rateLimits(env);

  router.post("/register", limits.newCompany, controller.register);
  router.post("/login", limits.signIn, controller.login);
  router.post("/refresh", controller.refresh);
  router.post("/logout", controller.logout);

  const google = createGoogleOAuthHandlers(env, db, authService);
  router.get("/google", google.authorize);
  router.get("/google/callback", google.callback);

  return router;
}

/** For every signed-in user, whatever their role. */
export function createProtectedAuthRouter(controller: AuthController, env: Env, db: DbClient): Router {
  const router = Router();
  const limits = rateLimits(env);
  router.use(createAuthMiddleware(db, env), limits.person);
  router.get("/me", controller.me);
  router.post("/change-password", limits.ownPassword, controller.changePassword);
  router.post("/mfa/enroll", controller.mfaEnroll);
  router.post("/mfa/verify", limits.ownPassword, controller.mfaVerify);
  return router;
}
