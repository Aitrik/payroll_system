import type { Permission } from "./permissions";

export const ROUTES = {
  login: "/login",
  register: "/register",
  dashboard: "/",
  employees: "/employees",
  employee: (id: string) => `/employees/${id}`,
  departments: "/departments",
  payroll: "/payroll",
  payslips: "/payslips",
  salaryStructure: "/salary-structure",
  clients: "/clients",
  projects: "/projects",
  domains: "/domains",
  vms: "/vms",
  users: "/users",
  settings: "/settings",
} as const;

/** The one place that says which permission a page needs. Used by the router and the menu. */
export const ROUTE_PERMISSIONS: Record<string, Permission> = {
  [ROUTES.employees]: "employees.manage",
  [ROUTES.departments]: "employees.manage",
  [ROUTES.payroll]: "payroll.manage",
  [ROUTES.payslips]: "payslips.own",
  [ROUTES.salaryStructure]: "salary.manage",
  [ROUTES.clients]: "business.manage",
  [ROUTES.projects]: "business.manage",
  [ROUTES.domains]: "business.manage",
  [ROUTES.vms]: "business.manage",
  [ROUTES.users]: "users.manage",
};
