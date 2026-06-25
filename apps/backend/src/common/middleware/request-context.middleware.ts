import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { requestContext } from "../context/request-context.js";

export function requestContextMiddleware(req: Request, _res: Response, next: NextFunction): void {
  const correlationId = (req.headers["x-correlation-id"] as string) || randomUUID();
  const ipAddress = req.ip;

  requestContext.run({ correlationId, ipAddress }, () => {
    next();
  });
}
