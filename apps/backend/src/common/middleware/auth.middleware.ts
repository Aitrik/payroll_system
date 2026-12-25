import type { DbClient } from "../database/prisma.js";
import { checkSession } from "../auth/session-check.js";
import type { NextFunction, Request, Response } from "express";
import type { Env } from "../../config/env.js";
import { verifyAccessToken } from "../auth/jwt.js";
import { getRequestContext, requestContext } from "../context/request-context.js";
import { AppError, UnauthorizedError } from "../errors/app-error.js";

export function createAuthMiddleware(db: DbClient, env: Env) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const token = req.cookies?.[env.COOKIE_ACCESS_NAME];
      if (!token) {
        throw new UnauthorizedError("Authentication required");
      }

      const payload = verifyAccessToken(env, token);
      const account = await checkSession(db, payload);
      const ctx = requestContext.getStore();
      if (ctx) {
        ctx.userId = BigInt(payload.sub);
        ctx.companyId = BigInt(payload.companyId);
        ctx.permissions = account.permissions;
        ctx.mustChangePassword = account.mustChangePassword;
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}

/** Someone still using a password that another person chose can only replace it. */
export function requireOwnPassword(_req: Request, _res: Response, next: NextFunction): void {
  if (getRequestContext()?.mustChangePassword) {
    throw new AppError(403, "PASSWORD_CHANGE_REQUIRED", "Choose your own password first");
  }
  next();
}
