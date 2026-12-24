import type { EmployeeStatus, Prisma } from "@prisma/client";
import type { DbClient } from "../common/database/prisma.js";
import { withTenant } from "../common/database/prisma.js";
import type { PageQuery } from "../common/http/request.js";
import { requireDepartment } from "../departments/departments.repository.js";
import { NotFoundError } from "../common/errors/app-error.js";
import { assertEmailFree } from "../users/logins.js";
import { maskPrivate, sealPrivate, unsealPrivate } from "./private-fields.js";
import { hashPassword } from "../common/crypto/password.js";

export interface ListEmployeesOptions extends PageQuery {
  companyId: bigint;
  search?: string;
  department?: string;
  status?: EmployeeStatus;
}

export interface CreateEmployeeOptions {
  companyId: bigint;
  createdBy: bigint;
  /** They sign in to the portal with these. */
  workEmail: string;
  password: string;
  profile: Omit<Prisma.EmployeeUncheckedCreateInput, "companyId" | "employeeCode" | "userId" | "createdBy">;
}

/** null clears an optional field; a missing key leaves it unchanged. */
export type UpdateEmployeeData = Omit<Prisma.EmployeeUncheckedUpdateInput, "id" | "publicId" | "companyId" | "createdBy" | "department"> & {
  department?: string | null;
};

const SORTABLE = new Set(["employeeCode", "name", "department", "designation", "dateOfJoining", "status", "created_at"]);

const SELECT = {
  id: true,
  publicId: true,
  employeeCode: true,
  firstName: true,
  lastName: true,
  department: true,
  designation: true,
  employmentType: true,
  dateOfJoining: true,
  dateOfLeaving: true,
  workState: true,
  status: true,
  phone: true,
  personalEmail: true,
  gender: true,
  dateOfBirth: true,
  addressLine1: true,
  city: true,
  state: true,
  pincode: true,
  basicSalaryPaise: true,
  annualCtcPaise: true,
  panNumber: true,
  pfNumber: true,
  esiNumber: true,
  ifscCode: true,
  bankName: true,
  createdAt: true,
} satisfies Prisma.EmployeeSelect;
export type EmployeeRecord = Prisma.EmployeeGetPayload<{ select: typeof SELECT }>;

export class EmployeesRepository {
  constructor(
    private readonly db: DbClient,
    private readonly key: Buffer,
  ) {}

  async list(opts: ListEmployeesOptions) {
    const { companyId, page, pageSize, sortOrder, search, department, status } = opts;
    const skip = (page - 1) * pageSize;

    const sortField = SORTABLE.has(opts.sortField) ? opts.sortField : "employeeCode";

    const orderBy: Prisma.EmployeeOrderByWithRelationInput[] =
      sortField === "name"
        ? [{ firstName: sortOrder }, { lastName: sortOrder }]
        : sortField === "created_at"
          ? [{ createdAt: sortOrder }]
          : sortField === "department" || sortField === "designation"
            ? [{ [sortField]: { sort: sortOrder, nulls: "last" } }]
            : [{ [sortField]: sortOrder }];
    // Settles ties, so nobody is repeated or skipped between pages.
    orderBy.push({ id: "asc" });

    const where: Prisma.EmployeeWhereInput = {
      companyId,
      ...(search
        ? {
            OR: [
              { firstName: { contains: search, mode: "insensitive" } },
              { lastName: { contains: search, mode: "insensitive" } },
              { employeeCode: { contains: search, mode: "insensitive" } },
              { department: { contains: search, mode: "insensitive" } },
              { designation: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(department ? { department } : {}),
      ...(status ? { status } : {}),
    };

    return withTenant(this.db, companyId, async (tx) => {
      if (opts.sortField === "salary" || opts.sortField === "pf") {
        const ids = await this.idsBySalary(tx, companyId, where, opts.sortField, sortOrder);
        const pageIds = ids.slice(skip, skip + pageSize);
        const found = await tx.employee.findMany({ where: { companyId, id: { in: pageIds } }, select: SELECT });
        const byId = new Map(found.map((e) => [e.id, e]));
        return { employees: this.masked(pageIds.flatMap((id) => byId.get(id) ?? [])), total: ids.length };
      }

      const [employees, total] = await Promise.all([
        tx.employee.findMany({ where, orderBy, skip, take: pageSize, select: SELECT }),
        tx.employee.count({ where }),
      ]);
      return { employees: this.masked(employees), total };
    });
  }

  /** Matching employees ordered by today's yearly pay or PF. Those with no salary set always come last. */
  private async idsBySalary(
    tx: Prisma.TransactionClient,
    companyId: bigint,
    where: Prisma.EmployeeWhereInput,
    field: "salary" | "pf",
    order: Prisma.SortOrder,
  ): Promise<bigint[]> {
    const { timezone } = await tx.company.findUniqueOrThrow({ where: { id: companyId }, select: { timezone: true } });
    const today = new Date(new Date().toLocaleDateString("en-CA", { timeZone: timezone }));

    const employees = await tx.employee.findMany({ where, select: { id: true }, orderBy: { id: "asc" } });
    const salaries = await tx.employeeSalaryAssignment.findMany({
      where: {
        companyId,
        employee: where,
        effectiveFrom: { lte: today },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: today } }],
      },
      orderBy: [{ effectiveFrom: "asc" }, { id: "asc" }],
      select: {
        employeeId: true,
        annualCtcPaise: true,
        monthlyBasicPaise: true,
        pfApplicable: true,
        structure: {
          select: { components: { where: { component: { calculationType: "statutory_pf" } }, select: { id: true }, take: 1 } },
        },
      },
    });

    // In date order, so each employee ends up with their newest salary.
    const values = new Map<bigint, number>();
    for (const s of salaries) {
      const yearlyPay = Number(s.monthlyBasicPaise !== null ? s.monthlyBasicPaise * 12n : s.annualCtcPaise);
      const hasPf = s.pfApplicable || !!s.structure?.components.length;
      values.set(s.employeeId, field === "pf" ? Number(hasPf) : yearlyPay);
    }

    const direction = order === "desc" ? -1 : 1;
    return employees
      .map((e) => ({ id: e.id, value: values.get(e.id) }))
      .sort((a, b) => {
        if (a.value === undefined || b.value === undefined) return Number(a.value === undefined) - Number(b.value === undefined);
        return (a.value - b.value) * direction;
      })
      .map((e) => e.id);
  }

  async getOne(companyId: bigint, publicId: string) {
    const employee = await withTenant(this.db, companyId, (tx) => tx.employee.findFirst({ where: { publicId, companyId }, select: SELECT }));
    return employee && unsealPrivate(employee, this.key);
  }

  /** The portal login behind an employee record. */
  async loginIdOf(companyId: bigint, publicId: string): Promise<bigint> {
    const employee = await withTenant(this.db, companyId, (tx) =>
      tx.employee.findFirst({ where: { publicId, companyId }, select: { userId: true } }),
    );
    if (!employee) throw new NotFoundError("Employee not found");
    if (!employee.userId) throw new NotFoundError("This employee has no login");
    return employee.userId;
  }

  private masked(employees: EmployeeRecord[]) {
    return employees.map((e) => maskPrivate(unsealPrivate(e, this.key)));
  }

  async create(opts: CreateEmployeeOptions) {
    await assertEmailFree(this.db, opts.workEmail);
    const passwordHash = await hashPassword(opts.password);

    const created = await withTenant(this.db, opts.companyId, async (tx) => {
      const count = await tx.employee.count({ where: { companyId: opts.companyId } });
      const employeeCode = `EMP${String(count + 1).padStart(3, "0")}`;

      // Create portal user account first
      const user = await tx.user.create({
        data: {
          companyId: opts.companyId,
          email: opts.workEmail.toLowerCase(),
          passwordHash,
          firstName: opts.profile.firstName,
          lastName: opts.profile.lastName,
          role: "employee",
          status: "active",
          mustChangePassword: true,
          createdBy: opts.createdBy,
        },
        select: { id: true },
      });

      // Create employee record linked to the user
      return tx.employee.create({
        data: {
          ...sealPrivate(opts.profile, this.key),
          department: await this.checkedDepartment(tx, opts.companyId, opts.profile.department),
          companyId: opts.companyId,
          employeeCode,
          userId: user.id,
          createdBy: opts.createdBy,
        },
        select: SELECT,
      });
    });
    return unsealPrivate(created, this.key);
  }

  async update(companyId: bigint, publicId: string, updatedBy: bigint, data: UpdateEmployeeData) {
    const updated = await withTenant(this.db, companyId, async (tx) => {
      const employee = await tx.employee.findFirst({
        where: { publicId, companyId },
        select: { id: true },
      });

      if (!employee) return null;

      return tx.employee.update({
        where: { id: employee.id },
        data: { ...sealPrivate(data, this.key), department: await this.checkedDepartment(tx, companyId, data.department), updatedBy },
        select: SELECT,
      });
    });
    return updated && unsealPrivate(updated, this.key);
  }

  /** A name from the company's list. Null (none) and undefined (unchanged) pass through. */
  private async checkedDepartment(tx: Prisma.TransactionClient, companyId: bigint, name: string | null | undefined) {
    return name ? requireDepartment(tx, companyId, name) : name;
  }
}
