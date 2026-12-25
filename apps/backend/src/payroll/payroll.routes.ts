import type { Router } from "express";
import type { DbClient } from "../common/database/prisma.js";
import { createProtectedRouter } from "../common/http/protected-router.js";
import { requirePermission } from "../common/middleware/permission.middleware.js";
import { rateLimits } from "../common/middleware/rate-limit.middleware.js";
import { getFieldEncryptionKeyBuffer, type Env } from "../config/env.js";
import { DeductionSettingsController, DeductionSettingsRepository } from "./deduction-settings.js";
import { PayrollController } from "./payroll.controller.js";
import { PayrollRepository } from "./payroll.repository.js";

export function createPayrollRouter(db: DbClient, env: Env): Router {
  const router = createProtectedRouter(db, env, "everyone");
  const view = requirePermission("payroll.prepare", "payroll.confirm");
  const prepare = requirePermission("payroll.prepare");
  const confirm = requirePermission("payroll.confirm");
  const limited = rateLimits(env).payroll;
  const controller = new PayrollController(new PayrollRepository(db, getFieldEncryptionKeyBuffer(env)));

  router.get("/runs", view, controller.list);
  router.get("/runs/:id", view, controller.getOne);
  router.post("/runs", prepare, limited, controller.generate);
  router.delete("/runs/:id", prepare, controller.deleteRun);
  router.post("/runs/:id/recalculate", prepare, limited, controller.recalculate);
  router.get("/runs/:id/unpaid-leave/suggested", prepare, controller.suggestUnpaidLeave);
  router.put("/runs/:id/unpaid-leave", prepare, limited, controller.saveUnpaidLeave);
  router.put("/runs/:id/adjustments", prepare, limited, controller.saveAdjustments);
  // One person can prepare a run and another make it final.
  router.post("/runs/:id/lock", confirm, controller.lock);
  router.post("/runs/:id/unlock", confirm, controller.unlock);

  const settings = new DeductionSettingsController(new DeductionSettingsRepository(db));
  // The states in it are also needed for work locations.
  router.get("/settings", requirePermission("settings.manage", "masters.manage", "payroll.prepare", "payroll.confirm"), settings.get);
  router.put("/settings", requirePermission("settings.manage"), settings.update);
  router.get("/tax/:id/:financialYear", requirePermission("salaries.view"), settings.getTax);
  router.put("/tax/:id/:financialYear", requirePermission("salaries.manage"), settings.saveTax);

  return router;
}

/** The signed-in person's own payslips, whatever their role. */
export function createPayslipsRouter(db: DbClient, env: Env): Router {
  const router = createProtectedRouter(db, env, "everyone");
  router.get("/", new PayrollController(new PayrollRepository(db, getFieldEncryptionKeyBuffer(env))).ownPayslips);
  return router;
}
