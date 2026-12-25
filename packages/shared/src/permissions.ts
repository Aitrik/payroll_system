/** Everything a role can allow. The roles page lists these, and the backend checks them. */
export const PERMISSIONS = [
  "employees.view",
  "employees.manage",
  "logins.manage",
  "salaries.view",
  "salaries.manage",
  "payroll.prepare",
  "payroll.confirm",
  "attendance.view",
  "attendance.manage",
  "business.view",
  "business.manage",
  "masters.manage",
  "settings.manage",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/**
 * What a signed-in person can do. `access.manage` is roles and other people's access: only
 * company admins ever have it. The `own.` ones come with being an employee.
 */
export type SessionPermission = Permission | "access.manage" | "own.payslips" | "own.attendance";

/** Changing something includes seeing it, and a salary can't be shown without the person it belongs to. */
const INCLUDES: Partial<Record<Permission, readonly Permission[]>> = {
  "employees.manage": ["employees.view"],
  "logins.manage": ["employees.view"],
  "salaries.view": ["employees.view"],
  "salaries.manage": ["salaries.view", "employees.view"],
  "attendance.manage": ["attendance.view"],
  "business.manage": ["business.view"],
};

/** What comes along with a permission. */
export const includedIn = (permission: Permission): readonly Permission[] => INCLUDES[permission] ?? [];

/** The chosen permissions with everything they include, always in the same order. */
export function completePermissions(chosen: readonly string[]): Permission[] {
  const all = new Set<string>(chosen);
  for (const permission of PERMISSIONS) if (all.has(permission)) for (const p of includedIn(permission)) all.add(p);
  return PERMISSIONS.filter((p) => all.has(p));
}
