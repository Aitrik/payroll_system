import type { NextFunction, Request, Response } from "express";
import type { Env } from "../../config/env.js";
import { verifyAccessToken } from "../auth/jwt.js";
import { requestContext } from "../context/request-context.js";
import { UnauthorizedError } from "../errors/app-error.js";

export function createAuthMiddleware(env: Env) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const token = req.cookies?.[env.COOKIE_ACCESS_NAME];
      if (!token) {
        throw new UnauthorizedError("Authentication required");
      }

      const payload = verifyAccessToken(env, token);
      const ctx = requestContext.getStore();
      if (ctx) {
        ctx.userId = BigInt(payload.sub);
        ctx.companyId = BigInt(payload.companyId);
        ctx.roles = payload.roles;
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}

export function createOptionalAuthMiddleware(env: Env) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const token = req.cookies?.[env.COOKIE_ACCESS_NAME];
    if (token) {
      try {
        const payload = verifyAccessToken(env, token);
        const ctx = requestContext.getStore();
        if (ctx) {
          ctx.userId = BigInt(payload.sub);
          ctx.companyId = BigInt(payload.companyId);
          ctx.roles = payload.roles;
        }
      } catch {
        // optional — ignore invalid token
      }
    }
    next();
  };
}
