import type { Router } from "express";
import type { DbClient } from "../common/database/prisma.js";
import { createProtectedRouter } from "../common/http/protected-router.js";
import { requirePermission } from "../common/middleware/permission.middleware.js";
import type { Env } from "../config/env.js";
import { AttendanceController } from "./attendance.controller.js";
import { AttendanceRepository } from "./attendance.repository.js";

export function createAttendanceRouter(db: DbClient, env: Env): Router {
  // "/me" is each person's own attendance, whatever their role.
  const router = createProtectedRouter(db, env, "everyone");
  const controller = new AttendanceController(new AttendanceRepository(db));

  router.get("/me", controller.own);
  router.post("/me/check-in", controller.checkIn);
  router.post("/me/check-out", controller.checkOut);

  router.get("/", requirePermission("attendance.view"), controller.list);
  router.put("/", requirePermission("attendance.manage"), controller.change);

  return router;
}
