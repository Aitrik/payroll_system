import type { Permission } from "./permissions";

export const ROUTES = {
  login: "/login",
  register: "/register",
  dashboard: "/",
  employees: "/employees",
  employee: (id: string) => `/employees/${id}`,
  departments: "/departments",
  attendance: "/attendance",
  ownAttendance: "/my-attendance",
  payroll: "/payroll",
  payslips: "/payslips",
  salaryStructure: "/salary-structure",
  clients: "/clients",
  projects: "/projects",
  domains: "/domains",
  vms: "/vms",
  masters: "/masters",
  users: "/users",
  roles: "/roles",
  settings: "/settings",
} as const;

/** The one place that says who can open a page: people with at least one of these. Used by the router and the menu. */
export const ROUTE_PERMISSIONS: Record<string, readonly Permission[]> = {
  [ROUTES.employees]: ["employees.view"],
  [ROUTES.departments]: ["employees.view", "masters.manage"],
  [ROUTES.attendance]: ["attendance.view"],
  [ROUTES.ownAttendance]: ["own.attendance"],
  [ROUTES.payroll]: ["payroll.prepare", "payroll.confirm"],
  [ROUTES.payslips]: ["own.payslips"],
  [ROUTES.salaryStructure]: ["salaries.view"],
  [ROUTES.clients]: ["business.view"],
  [ROUTES.projects]: ["business.view"],
  [ROUTES.domains]: ["business.view"],
  [ROUTES.vms]: ["business.view"],
  [ROUTES.masters]: ["masters.manage"],
  [ROUTES.users]: ["access.manage"],
  [ROUTES.roles]: ["access.manage"],
};
