import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import type { Env } from "./config/env.js";
import type { DbClient } from "./common/database/prisma.js";
import { errorMiddleware } from "./common/middleware/error.middleware.js";
import { requestContextMiddleware } from "./common/middleware/request-context.middleware.js";
import { createAuthMiddleware } from "./common/middleware/auth.middleware.js";
import { createTenantMiddleware } from "./common/middleware/tenant.middleware.js";
import { AuthService } from "./auth/auth.service.js";
import { AuthController } from "./auth/auth.controller.js";
import { createAuthRouter, createProtectedAuthRouter } from "./auth/auth.routes.js";
import { createHealthRouter } from "./common/routes/health.routes.js";
import { createUsersRouter } from "./users/users.routes.js";
import { createEmployeesRouter } from "./employees/employees.routes.js";
import { createPayrollRouter } from "./payroll/payroll.routes.js";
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
  const authMiddleware = createAuthMiddleware(env);
  const tenantMiddleware = createTenantMiddleware(db);

  app.use(createHealthRouter(db));
  app.use("/auth", createAuthRouter(authController, env, db, authService));
  app.use("/auth", createProtectedAuthRouter(authController, authMiddleware, tenantMiddleware));
  app.use("/users", createUsersRouter(db, env));
  app.use("/employees", createEmployeesRouter(db, env));
  app.use("/payroll", createPayrollRouter(db, env));
  app.use("/salary-structure", createSalaryStructureRouter(db, env));

  app.use(errorMiddleware);

  return app;
}
