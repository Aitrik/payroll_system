import { Router } from "express";
import rateLimit from "express-rate-limit";
import type { AuthController } from "./auth.controller.js";
import type { Env } from "../config/env.js";
import type { DbClient } from "../common/database/prisma.js";
import { createGoogleOAuthHandlers } from "./google.oauth.js";
import type { AuthService } from "./auth.service.js";

export function createAuthRouter(controller: AuthController, env: Env, db: DbClient, authService: AuthService): Router {
  const router = Router();

  const authLimiter = rateLimit({
    windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
    max: env.AUTH_RATE_LIMIT_MAX,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: { code: "RATE_LIMITED", message: "Too many auth attempts. Try again later." },
    },
  });

  router.use(authLimiter);

  router.post("/register", controller.register);
  router.post("/login", controller.login);
  router.post("/refresh", controller.refresh);
  router.post("/logout", controller.logout);

  // Google OAuth (no rate limit — redirect flow, not brute-forceable)
  const google = createGoogleOAuthHandlers(env, db, authService);
  router.get("/google", google.authorize);
  router.get("/google/callback", google.callback);

  return router;
}

export function createProtectedAuthRouter(
  controller: AuthController,
  authMiddleware: ReturnType<typeof import("../common/middleware/auth.middleware.js").createAuthMiddleware>,
  tenantMiddleware: ReturnType<typeof import("../common/middleware/tenant.middleware.js").createTenantMiddleware>,
): Router {
  const router = Router();
  router.use(authMiddleware, tenantMiddleware);
  router.get("/me", controller.me);
  router.post("/mfa/enroll", controller.mfaEnroll);
  router.post("/mfa/verify", controller.mfaVerify);
  return router;
}
