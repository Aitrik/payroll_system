import type { Prisma } from "@prisma/client";
import type { Permission } from "@payroll/shared";

const HR: Permission[] = [
  "employees.view", "employees.manage", "logins.manage", "salaries.view", "salaries.manage",
  "payroll.prepare", "attendance.view", "attendance.manage", "masters.manage",
];

/** What every new company starts with. HR can be changed or deleted; the other two can't. */
export async function addStarterRoles(tx: Prisma.TransactionClient, companyId: bigint): Promise<{ adminRoleId: string }> {
  const admin = await tx.role.create({ data: { companyId, name: "Company admin", kind: "admin" }, select: { id: true } });
  await tx.role.createMany({
    data: [{ companyId, name: "Employee", kind: "employee", permissions: [] }, { companyId, name: "HR", kind: "custom", permissions: HR }],
  });
  return { adminRoleId: admin.id };
}
