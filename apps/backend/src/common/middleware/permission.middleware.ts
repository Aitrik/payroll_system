import type { SessionPermission } from "@payroll/shared";
import type { NextFunction, Request, Response } from "express";
import { can } from "../context/request-context.js";
import { ForbiddenError } from "../errors/app-error.js";

/** Lets someone through who has at least one of these. */
export function requirePermission(...anyOf: SessionPermission[]) {
  return (_req: Request, _res: Response, next: NextFunction): void => {
    if (!anyOf.some(can)) throw new ForbiddenError("Your role doesn't allow this");
    next();
  };
}
