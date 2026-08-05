import type { EmployeeStatus, EmploymentType, Gender, Prisma } from "@prisma/client";
import type { DbClient } from "../common/database/prisma.js";
import { withTenant } from "../common/database/prisma.js";
import { hashPassword } from "../common/crypto/password.js";

export interface ListEmployeesOptions {
  companyId: bigint;
  page: number;
  pageSize: number;
  sortField: string;
  sortOrder: "asc" | "desc";
  search?: string;
  department?: string;
  status?: string;
}

export interface CreateEmployeeOptions {
  companyId: bigint;
  createdBy: bigint;
  workEmail: string;
  password: string;
  firstName: string;
  lastName: string;
  dateOfBirth?: Date;
  gender?: Gender;
  phone?: string;
  personalEmail?: string;
  addressLine1?: string;
  city?: string;
  state?: string;
  pincode?: string;
  department?: string;
  designation?: string;
  employmentType: EmploymentType;
  dateOfJoining: Date;
  status: EmployeeStatus;
  basicSalaryPaise: bigint;
  annualCtcPaise: bigint;
  panNumber?: string;
  pfNumber?: string;
  esiNumber?: string;
  ifscCode?: string;
  bankName?: string;
}

const SORTABLE = new Set(["employeeCode", "name", "department", "designation", "dateOfJoining", "status", "created_at"]);

const SELECT = {
  id: true,
  employeeCode: true,
  firstName: true,
  lastName: true,
  department: true,
  designation: true,
  employmentType: true,
  dateOfJoining: true,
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
} as const;

export class EmployeesRepository {
  constructor(private readonly db: DbClient) {}

  async list(opts: ListEmployeesOptions) {
    const { companyId, page, pageSize, search, department, status } = opts;
    const skip = (page - 1) * pageSize;

    const sortField = SORTABLE.has(opts.sortField) ? opts.sortField : "employeeCode";
    const sortOrder: Prisma.SortOrder = opts.sortOrder === "desc" ? "desc" : "asc";

    const orderBy: Prisma.EmployeeOrderByWithRelationInput | Prisma.EmployeeOrderByWithRelationInput[] =
      sortField === "name"
        ? [{ firstName: sortOrder }, { lastName: sortOrder }]
        : sortField === "created_at"
          ? { createdAt: sortOrder }
          : ({ [sortField]: sortOrder } as Prisma.EmployeeOrderByWithRelationInput);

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
      ...(department ? { department: { contains: department, mode: "insensitive" } } : {}),
      ...(status ? { status: { equals: status as EmployeeStatus } } : {}),
    };

    return withTenant(this.db, companyId, async (tx) => {
      const [employees, total] = await Promise.all([
        tx.employee.findMany({ where, orderBy, skip, take: pageSize, select: SELECT }),
        tx.employee.count({ where }),
      ]);
      return { employees, total };
    });
  }

  async getOne(companyId: bigint, id: bigint) {
    return withTenant(this.db, companyId, async (tx) => {
      return tx.employee.findFirst({ where: { id, companyId }, select: SELECT });
    });
  }

  async create(opts: CreateEmployeeOptions) {
    const passwordHash = await hashPassword(opts.password);

    return withTenant(this.db, opts.companyId, async (tx) => {
      const count = await tx.employee.count({ where: { companyId: opts.companyId } });
      const employeeCode = `EMP${String(count + 1).padStart(3, "0")}`;

      // Create portal user account first
      const user = await tx.user.create({
        data: {
          companyId: opts.companyId,
          email: opts.workEmail,
          passwordHash,
          firstName: opts.firstName,
          lastName: opts.lastName,
          role: "employee",
          status: "active",
          createdBy: opts.createdBy,
        },
        select: { id: true },
      });

      // Create employee record linked to the user
      return tx.employee.create({
        data: {
          companyId: opts.companyId,
          employeeCode,
          userId: user.id,
          firstName: opts.firstName,
          lastName: opts.lastName,
          dateOfBirth: opts.dateOfBirth,
          gender: opts.gender,
          phone: opts.phone,
          personalEmail: opts.personalEmail,
          addressLine1: opts.addressLine1,
          city: opts.city,
          state: opts.state,
          pincode: opts.pincode,
          department: opts.department,
          designation: opts.designation,
          employmentType: opts.employmentType,
          dateOfJoining: opts.dateOfJoining,
          status: opts.status,
          basicSalaryPaise: opts.basicSalaryPaise,
          annualCtcPaise: opts.annualCtcPaise,
          panNumber: opts.panNumber,
          pfNumber: opts.pfNumber,
          esiNumber: opts.esiNumber,
          ifscCode: opts.ifscCode,
          bankName: opts.bankName,
          createdBy: opts.createdBy,
        },
        select: SELECT,
      });
    });
  }

  async update(companyId: bigint, id: bigint, updatedBy: bigint, data: Partial<Omit<CreateEmployeeOptions, "companyId" | "createdBy">>) {
    return withTenant(this.db, companyId, async (tx) => {
      const employee = await tx.employee.findFirst({
        where: { id, companyId },
        select: { id: true },
      });

      if (!employee) return null;

      return tx.employee.update({
        where: { id: employee.id },
        data: { ...data, updatedBy },
        select: SELECT,
      });
    });
  }
}
