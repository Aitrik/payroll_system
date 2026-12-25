import type { ComponentType } from "react";
import { createBrowserRouter } from "react-router";
import { ROUTES } from "@/config/routes";
import { AppLayout } from "../layout/app-layout";
import { GuestOnly, RequirePermission, RequireSession } from "./guards";
import { NotFoundPage, RouteErrorPage } from "./status-pages";

/** Loads each page's code the first time it is opened. */
const page = (load: () => Promise<{ default: ComponentType }>) => async () => ({ Component: (await load()).default });

export const router = createBrowserRouter([
  {
    ErrorBoundary: RouteErrorPage,
    HydrateFallback: () => null,
    children: [
      {
        Component: GuestOnly,
        children: [
          { path: ROUTES.login, lazy: page(() => import("@/features/auth/pages/login-page")) },
          { path: ROUTES.register, lazy: page(() => import("@/features/auth/pages/register-page")) },
        ],
      },
      {
        Component: RequireSession,
        children: [
          {
            Component: AppLayout,
            children: [
              {
                ErrorBoundary: RouteErrorPage,
                Component: RequirePermission,
                children: [
                  { path: ROUTES.dashboard, lazy: page(() => import("@/features/dashboard/pages/dashboard-page")) },
                  { path: ROUTES.employees, lazy: page(() => import("@/features/employees/pages/employees-page")) },
                  { path: ROUTES.employee(":id"), lazy: page(() => import("@/features/employees/pages/employee-page")) },
                  { path: ROUTES.departments, lazy: page(() => import("@/features/departments/pages/departments-page")) },
                  { path: ROUTES.attendance, lazy: page(() => import("@/features/attendance/pages/attendance-page")) },
                  { path: ROUTES.ownAttendance, lazy: page(() => import("@/features/attendance/pages/my-attendance-page")) },
                  { path: ROUTES.payroll, lazy: page(() => import("@/features/payroll/pages/payroll-page")) },
                  { path: ROUTES.payslips, lazy: page(() => import("@/features/payroll/pages/my-payslips-page")) },
                  {
                    path: ROUTES.salaryStructure,
                    lazy: page(() => import("@/features/salary-structure/pages/salary-structure-page")),
                  },
                  { path: ROUTES.clients, lazy: page(() => import("@/features/business/pages/clients-page")) },
                  { path: ROUTES.projects, lazy: page(() => import("@/features/business/pages/projects-page")) },
                  { path: ROUTES.domains, lazy: page(() => import("@/features/business/pages/domains-page")) },
                  { path: ROUTES.vms, lazy: page(() => import("@/features/business/pages/vms-page")) },
                  { path: ROUTES.masters, lazy: page(() => import("@/features/masters/pages/masters-page")) },
                  { path: ROUTES.roles, lazy: page(() => import("@/features/roles/pages/roles-page")) },
                  { path: ROUTES.users, lazy: page(() => import("@/features/users/pages/users-page")) },
                  { path: ROUTES.settings, lazy: page(() => import("@/features/settings/pages/settings-page")) },
                  { path: "*", Component: NotFoundPage },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
]);
