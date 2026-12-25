import type { SessionPermission } from "@payroll/shared";

/**
 * What the signed-in person's role allows. The backend sends the list with the session and
 * enforces it on every request; here it only decides what the screen shows.
 */
export type Permission = SessionPermission;

/** Anyone who sees the company's figures, not only their own. */
export const COMPANY_DASHBOARD: readonly Permission[] = [
  "employees.view", "payroll.prepare", "payroll.confirm", "attendance.view", "business.view",
];
