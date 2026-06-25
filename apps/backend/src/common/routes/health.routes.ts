import { Router } from "express";
import type { DbClient } from "../common/database/prisma.js";

export function createHealthRouter(db: DbClient): Router {
  const router = Router();

  router.get("/health", (_req, res) => {
    res.json({ status: "ok", service: "payroll-api" });
  });

  router.get("/health/db", async (_req, res) => {
    try {
      await db.$queryRaw`SELECT 1`;
      res.json({ status: "ok", database: "connected" });
    } catch {
      res.status(503).json({ status: "error", database: "disconnected" });
    }
  });

  return router;
}
