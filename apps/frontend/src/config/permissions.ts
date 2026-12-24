export type Role = "company_admin" | "hr" | "employee";

export type Permission = "employees.manage" | "payroll.manage" | "salary.manage" | "users.manage";

/**
 * Mirrors the backend's requireRoles checks. It only decides what the screen shows:
 * the backend enforces every rule itself. Code checks permissions, never roles.
 */
const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  company_admin: ["employees.manage", "payroll.manage", "salary.manage", "users.manage"],
  hr: ["employees.manage", "payroll.manage", "salary.manage"],
  employee: [],
};

export const ROLE_LABELS: Record<Role, string> = {
  company_admin: "Company admin",
  hr: "HR",
  employee: "Employee",
};

export function roleHasPermission(role: string, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role as Role]?.includes(permission) ?? false;
}
