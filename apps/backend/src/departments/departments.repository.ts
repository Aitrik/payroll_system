import type { Prisma } from "@prisma/client";
import type { DbClient } from "../common/database/prisma.js";
import { withTenant } from "../common/database/prisma.js";
import { ConflictError, NotFoundError, ValidationError } from "../common/errors/app-error.js";

const SELECT = { id: true, name: true, _count: { select: { employees: true } } } satisfies Prisma.DepartmentSelect;

const findByName = (tx: Prisma.TransactionClient, companyId: bigint, name: string) =>
  tx.department.findFirst({ where: { companyId, name: { equals: name, mode: "insensitive" } }, select: { id: true, name: true } });

/** The department's name as it is spelled in the list. Employees can only have a department from it. */
export async function requireDepartment(tx: Prisma.TransactionClient, companyId: bigint, name: string): Promise<string> {
  const department = await findByName(tx, companyId, name.trim());
  if (!department) throw new ValidationError(`There is no department called "${name}". Add it to Departments first.`);
  return department.name;
}

export class DepartmentsRepository {
  constructor(private readonly db: DbClient) {}

  list(companyId: bigint) {
    return withTenant(this.db, companyId, (tx) =>
      tx.department.findMany({ where: { companyId }, orderBy: { name: "asc" }, select: SELECT }),
    );
  }

  create(companyId: bigint, name: string) {
    return withTenant(this.db, companyId, async (tx) => {
      await this.assertNameFree(tx, companyId, name);
      return tx.department.create({ data: { companyId, name }, select: SELECT });
    });
  }

  /** The database gives employees the new name too. Past payslips keep the old one. */
  rename(companyId: bigint, id: bigint, name: string) {
    return withTenant(this.db, companyId, async (tx) => {
      await this.requireOne(tx, companyId, id);
      await this.assertNameFree(tx, companyId, name, id);
      return tx.department.update({ where: { id }, data: { name }, select: SELECT });
    });
  }

  remove(companyId: bigint, id: bigint) {
    return withTenant(this.db, companyId, async (tx) => {
      const { name, _count } = await this.requireOne(tx, companyId, id);
      if (_count.employees > 0) {
        throw new ConflictError(`${name} still has ${_count.employees} employee(s). Move them to another department first.`);
      }
      await tx.department.delete({ where: { id } });
    });
  }

  private async requireOne(tx: Prisma.TransactionClient, companyId: bigint, id: bigint) {
    const department = await tx.department.findFirst({ where: { id, companyId }, select: SELECT });
    if (!department) throw new NotFoundError("Department not found");
    return department;
  }

  private async assertNameFree(tx: Prisma.TransactionClient, companyId: bigint, name: string, ownId?: bigint) {
    const existing = await findByName(tx, companyId, name);
    if (existing && existing.id !== ownId) throw new ConflictError(`${existing.name} is already in the list`);
  }
}
