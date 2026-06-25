import { Router } from "express";
import rateLimit from "express-rate-limit";
import type { AuthController } from "./auth.controller.js";
import type { Env } from "../config/env.js";

export function createAuthRouter(controller: AuthController, env: Env): Router {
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
