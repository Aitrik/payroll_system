import type { Router } from "express";
import type { DbClient } from "../common/database/prisma.js";
import { createProtectedRouter } from "../common/http/protected-router.js";
import type { Env } from "../config/env.js";
import { PayrollController } from "./payroll.controller.js";
import { PayrollRepository } from "./payroll.repository.js";

export function createPayrollRouter(db: DbClient, env: Env): Router {
  const router = createProtectedRouter(env, "company_admin", "hr");
  const controller = new PayrollController(new PayrollRepository(db));

  router.get("/runs", controller.list);
  router.get("/runs/:id", controller.getOne);
  router.post("/runs", controller.generate);
  router.delete("/runs/:id", controller.deleteRun);

  return router;
}
