import type { NextFunction, Request, Response } from "express";
import { ForbiddenError } from "../errors/app-error.js";
import { getRequestContext } from "../context/request-context.js";

export function requireRoles(...allowedRoles: string[]) {
  return (_req: Request, _res: Response, next: NextFunction): void => {
    const ctx = getRequestContext();
    const roles = ctx?.roles ?? [];
    const hasRole = roles.some((role) => allowedRoles.includes(role));
    if (!hasRole) {
      throw new ForbiddenError("Insufficient permissions");
    }
    next();
  };
}
