import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import type { Env } from "./config/env.js";
import type { DbClient } from "./common/database/prisma.js";
import { errorMiddleware } from "./common/middleware/error.middleware.js";
import { rateLimits } from "./common/middleware/rate-limit.middleware.js";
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
import { createRolesRouter } from "./roles/roles.routes.js";
import { createAttendanceRouter } from "./attendance/attendance.routes.js";
import { createMastersRouters } from "./masters/masters.routes.js";
import { createSetupRouter } from "./masters/setup.routes.js";
import { createSalaryStructureRouter } from "./salary-structure/salary-structure.routes.js";

export function createApp(env: Env, db: DbClient) {
  const app = express();

  // Without a proxy this must be 0, or visitors could make up an address for each request.
  app.set("trust proxy", env.TRUST_PROXY);

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      credentials: true,
    }),
  );
  // After CORS, so the browser may read the answer. Before anything that costs work.
  app.use(rateLimits(env).address);
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());
  app.use(requestContextMiddleware);

  const authService = new AuthService(db, env);
  const authController = new AuthController(authService, env);

  app.use(createHealthRouter(db));
  app.use("/auth", createAuthRouter(authController, env, db, authService));
  app.use("/auth", createProtectedAuthRouter(authController, env, db));
  app.use("/company", createCompanyRouter(db, env));
  app.use("/setup", createSetupRouter(db, env));
  app.use("/roles", createRolesRouter(db, env));
  app.use("/users", createUsersRouter(db, env));
  app.use("/employees", createEmployeesRouter(db, env));
  app.use("/departments", createDepartmentsRouter(db, env));
  app.use("/attendance", createAttendanceRouter(db, env));
  app.use("/payroll", createPayrollRouter(db, env));
  app.use("/payslips", createPayslipsRouter(db, env));
  app.use("/salary-structure", createSalaryStructureRouter(db, env));

  for (const [path, router] of [...createMastersRouters(db, env), ...createBusinessRouters(db, env)]) app.use(path, router);

  app.use(errorMiddleware);

  return app;
}
