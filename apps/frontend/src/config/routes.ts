import type { Permission } from "./permissions";

export const ROUTES = {
  login: "/login",
  register: "/register",
  dashboard: "/",
  employees: "/employees",
  employee: (id: string) => `/employees/${id}`,
  departments: "/departments",
  payroll: "/payroll",
  salaryStructure: "/salary-structure",
  users: "/users",
  settings: "/settings",
} as const;

/** The one place that says which permission a page needs. Used by the router and the menu. */
export const ROUTE_PERMISSIONS: Record<string, Permission> = {
  [ROUTES.employees]: "employees.manage",
  [ROUTES.departments]: "employees.manage",
  [ROUTES.payroll]: "payroll.manage",
  [ROUTES.salaryStructure]: "salary.manage",
  [ROUTES.users]: "users.manage",
};
