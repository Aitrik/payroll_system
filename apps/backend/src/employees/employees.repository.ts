import type { EmployeeStatus, Prisma } from "@prisma/client";
import type { DbClient } from "../common/database/prisma.js";
import { withTenant } from "../common/database/prisma.js";
import type { PageQuery } from "../common/http/request.js";
import { refuseOwn } from "../common/context/request-context.js";
import { ConflictError, NotFoundError } from "../common/errors/app-error.js";
import { requireListed } from "../masters/listed-names.js";
import { takeEmployeeCode } from "./employee-code.js";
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
  /** They sign in with a new login, or with one the company already has. */
  login: { workEmail: string; password: string } | { loginId: bigint };
  /** Left out for the next one. */
  employeeCode?: string;
  profile: Omit<Prisma.EmployeeUncheckedCreateInput, "companyId" | "employeeCode" | "userId" | "createdBy">;
}

/** null clears an optional field; a missing key leaves it unchanged. */
export type UpdateEmployeeData = Omit<Prisma.EmployeeUncheckedUpdateInput, "id" | "publicId" | "companyId" | "createdBy" | "employeeCode" | keyof ListedNames> & ListedNames & { employeeCode?: string };

/** Chosen from the company's lists. */
interface ListedNames {
  department?: string | null;
  designation?: string | null;
  workLocation?: string | null;
}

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
  workLocation: true,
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

  names(companyId: bigint) {
    return withTenant(this.db, companyId, (tx) =>
      tx.employee.findMany({
        where: { companyId }, orderBy: [{ firstName: "asc" }, { lastName: "asc" }, { id: "asc" }],
        select: { publicId: true, firstName: true, lastName: true, employeeCode: true, status: true },
      }),
    );
  }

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
    const { companyId, login } = opts;
    if ("workEmail" in login) await assertEmailFree(this.db, login.workEmail);
    const passwordHash = "password" in login ? await hashPassword(login.password) : null;

    const created = await withTenant(this.db, companyId, async (tx) => {
      const userId = "loginId" in login
        ? await this.unusedLogin(tx, companyId, login.loginId)
        : await this.newLogin(tx, opts, login.workEmail, passwordHash!);
      return tx.employee.create({
        data: {
          ...sealPrivate(opts.profile, this.key),
          ...(await this.checkedNames(tx, companyId, opts.profile)),
          companyId,
          employeeCode: await takeEmployeeCode(tx, companyId, opts.employeeCode),
          userId,
          createdBy: opts.createdBy,
        },
        select: SELECT,
      });
    });
    return unsealPrivate(created, this.key);
  }

  private async newLogin(tx: Prisma.TransactionClient, opts: CreateEmployeeOptions, email: string, passwordHash: string): Promise<bigint> {
    const { companyId, profile, createdBy } = opts;
    const { id: roleId } = await tx.role.findFirstOrThrow({ where: { companyId, kind: "employee" }, select: { id: true } });
    const user = await tx.user.create({
      data: {
        companyId, roleId, passwordHash, createdBy, email: email.toLowerCase(),
        firstName: profile.firstName, lastName: profile.lastName, mustChangePassword: true,
      },
      select: { id: true },
    });
    return user.id;
  }

  /** The login of someone in HR or an admin, who is now paid too. They keep their role. */
  private async unusedLogin(tx: Prisma.TransactionClient, companyId: bigint, id: bigint): Promise<bigint> {
    const user = await tx.user.findFirst({ where: { id, companyId }, select: { employee: { select: { employeeCode: true } } } });
    if (!user) throw new NotFoundError("Login not found");
    if (user.employee) throw new ConflictError(`This login already belongs to employee ${user.employee.employeeCode}`);
    return id;
  }

  async update(companyId: bigint, publicId: string, updatedBy: bigint, data: UpdateEmployeeData) {
    const updated = await withTenant(this.db, companyId, async (tx) => {
      const employee = await tx.employee.findFirst({
        where: { publicId, companyId },
        select: { id: true, userId: true },
      });

      if (!employee) return null;
      refuseOwn(employee.userId, "employee record");
      if (data.employeeCode) await takeEmployeeCode(tx, companyId, data.employeeCode, employee.id);

      return tx.employee.update({
        where: { id: employee.id },
        data: { ...sealPrivate(data, this.key), ...(await this.checkedNames(tx, companyId, data)), updatedBy },
        select: SELECT,
      });
    });
    return updated && unsealPrivate(updated, this.key);
  }

  /** Names from the company's lists. Null (none) and undefined (unchanged) pass through. */
  private async checkedNames(tx: Prisma.TransactionClient, companyId: bigint, names: ListedNames) {
    const check = async (list: keyof ListedNames) => {
      const name = names[list];
      return name ? requireListed(tx, companyId, list, name) : name;
    };
    return { department: await check("department"), designation: await check("designation"), workLocation: await check("workLocation") };
  }
}
