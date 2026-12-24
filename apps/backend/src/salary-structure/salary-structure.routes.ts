import type { Router } from "express";
import type { DbClient } from "../common/database/prisma.js";
import { createProtectedRouter } from "../common/http/protected-router.js";
import type { Env } from "../config/env.js";
import { SalaryStructureController } from "./salary-structure.controller.js";
import { SalaryStructureRepository } from "./salary-structure.repository.js";

export function createSalaryStructureRouter(db: DbClient, env: Env): Router {
  const router = createProtectedRouter(db, env, "company_admin", "hr");
  const controller = new SalaryStructureController(new SalaryStructureRepository(db));

  router.get("/components", controller.listComponents);
  router.post("/components", controller.createComponent);
  router.put("/components/:id", controller.updateComponent);
  router.delete("/components/:id", controller.deleteComponent);

  router.get("/structures", controller.listStructures);
  router.get("/structures/:id", controller.getStructure);
  router.post("/structures", controller.createStructure);
  router.put("/structures/:id", controller.updateStructure);
  router.delete("/structures/:id", controller.deleteStructure);

  router.get("/assignments", controller.listAssignments);
  router.post("/assignments", controller.assignSalary);

  return router;
}
