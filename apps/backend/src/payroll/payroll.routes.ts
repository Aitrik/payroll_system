import type { Router } from "express";
import type { DbClient } from "../common/database/prisma.js";
import { createProtectedRouter } from "../common/http/protected-router.js";
import { requireRoles } from "../common/middleware/rbac.middleware.js";
import { getFieldEncryptionKeyBuffer, type Env } from "../config/env.js";
import { DeductionSettingsController, DeductionSettingsRepository } from "./deduction-settings.js";
import { PayrollController } from "./payroll.controller.js";
import { PayrollRepository } from "./payroll.repository.js";

export function createPayrollRouter(db: DbClient, env: Env): Router {
  const router = createProtectedRouter(db, env, "company_admin", "hr");
  const controller = new PayrollController(new PayrollRepository(db, getFieldEncryptionKeyBuffer(env)));

  router.get("/runs", controller.list);
  router.get("/runs/:id", controller.getOne);
  router.post("/runs", controller.generate);
  router.delete("/runs/:id", controller.deleteRun);
  router.post("/runs/:id/recalculate", controller.recalculate);
  router.put("/runs/:id/unpaid-leave", controller.saveUnpaidLeave);
  router.put("/runs/:id/adjustments", controller.saveAdjustments);
  // HR prepares a run; an admin makes it final.
  router.post("/runs/:id/lock", requireRoles("company_admin"), controller.lock);
  router.post("/runs/:id/unlock", requireRoles("company_admin"), controller.unlock);

  const settings = new DeductionSettingsController(new DeductionSettingsRepository(db));
  router.get("/settings", settings.get);
  router.put("/settings", requireRoles("company_admin"), settings.update);
  router.get("/tax/:id/:financialYear", settings.getTax);
  router.put("/tax/:id/:financialYear", settings.saveTax);

  return router;
}

/** The signed-in person's own payslips, whatever their role. */
export function createPayslipsRouter(db: DbClient, env: Env): Router {
  const router = createProtectedRouter(db, env, "company_admin", "hr", "employee");
  router.get("/", new PayrollController(new PayrollRepository(db, getFieldEncryptionKeyBuffer(env))).ownPayslips);
  return router;
}
