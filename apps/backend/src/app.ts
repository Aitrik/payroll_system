import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import type { Env } from "./config/env.js";
import type { DbClient } from "./common/database/prisma.js";
import { errorMiddleware } from "./common/middleware/error.middleware.js";
import { requestContextMiddleware } from "./common/middleware/request-context.middleware.js";
import { AuthService } from "./auth/auth.service.js";
import { AuthController } from "./auth/auth.controller.js";
import { createAuthRouter, createProtectedAuthRouter } from "./auth/auth.routes.js";
import { createHealthRouter } from "./common/routes/health.routes.js";
import { createCompanyRouter } from "./company/company.routes.js";
import { createUsersRouter } from "./users/users.routes.js";
import { createEmployeesRouter } from "./employees/employees.routes.js";
import { createDepartmentsRouter } from "./departments/departments.routes.js";
import { createBusinessRouters } from "./business/business.routes.js";
import { createPayrollRouter, createPayslipsRouter } from "./payroll/payroll.routes.js";
import { createSalaryStructureRouter } from "./salary-structure/salary-structure.routes.js";

export function createApp(env: Env, db: DbClient) {
  const app = express();

  app.set("trust proxy", 1);

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());
  app.use(requestContextMiddleware);

  const authService = new AuthService(db, env);
  const authController = new AuthController(authService, env);

  app.use(createHealthRouter(db));
  app.use("/auth", createAuthRouter(authController, env, db, authService));
  app.use("/auth", createProtectedAuthRouter(authController, env, db));
  app.use("/company", createCompanyRouter(db, env));
  app.use("/users", createUsersRouter(db, env));
  app.use("/employees", createEmployeesRouter(db, env));
  app.use("/departments", createDepartmentsRouter(db, env));
  app.use("/payroll", createPayrollRouter(db, env));
  app.use("/payslips", createPayslipsRouter(db, env));
  app.use("/salary-structure", createSalaryStructureRouter(db, env));

  for (const [path, router] of createBusinessRouters(db, env)) app.use(path, router);

  app.use(errorMiddleware);

  return app;
}
