import type { Router } from "express";
import type { DbClient } from "../common/database/prisma.js";
import { createProtectedRouter } from "../common/http/protected-router.js";
import { requirePermission } from "../common/middleware/permission.middleware.js";
import type { Env } from "../config/env.js";
import { SalaryStructureController } from "./salary-structure.controller.js";
import { SalaryStructureRepository } from "./salary-structure.repository.js";

export function createSalaryStructureRouter(db: DbClient, env: Env): Router {
  const router = createProtectedRouter(db, env, ["salaries.view"]);
  const controller = new SalaryStructureController(new SalaryStructureRepository(db));
  const manage = requirePermission("salaries.manage");

  router.get("/components", controller.listComponents);
  router.post("/components", manage, controller.createComponent);
  router.put("/components/:id", manage, controller.updateComponent);
  router.delete("/components/:id", manage, controller.deleteComponent);

  router.get("/structures", controller.listStructures);
  router.get("/structures/:id", controller.getStructure);
  router.post("/structures", manage, controller.createStructure);
  router.put("/structures/:id", manage, controller.updateStructure);
  router.delete("/structures/:id", manage, controller.deleteStructure);

  router.get("/assignments", controller.listAssignments);
  router.post("/assignments", manage, controller.assignSalary);

  return router;
}
