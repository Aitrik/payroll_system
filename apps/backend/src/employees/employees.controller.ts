import type { Request, Response } from "express";
import { z } from "zod";
import type { EmployeeStatus, EmploymentType, Gender } from "@prisma/client";
import type { EmployeesRepository } from "./employees.repository.js";
import { getRequestContext } from "../common/context/request-context.js";
import { UnauthorizedError } from "../common/errors/app-error.js";

const createEmployeeSchema = z.object({
  workEmail: z.string().email(),
  password: z.string().min(8),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  dateOfBirth: z.string().optional(),
  gender: z.enum(["male", "female", "other"]).optional(),
  phone: z.string().optional(),
  personalEmail: z.string().email().optional().or(z.literal("")),
  addressLine1: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  pincode: z.string().optional(),
  department: z.string().optional(),
  designation: z.string().optional(),
  employmentType: z.enum(["full_time", "part_time", "contract", "intern"]).default("full_time"),
  dateOfJoining: z.string(),
  status: z.enum(["active", "probation", "on_leave", "terminated"]).default("active"),
  basicSalaryRupees: z.number().int().nonnegative().default(0),
  annualCtcRupees: z.number().int().nonnegative().default(0),
  panNumber: z.string().optional(),
  pfNumber: z.string().optional(),
  esiNumber: z.string().optional(),
  ifscCode: z.string().optional(),
  bankName: z.string().optional(),
});

function serializeEmployee(e: any) {
  return {
    id: e.id.toString(),
    employeeCode: e.employeeCode,
    name: `${e.firstName} ${e.lastName}`,
    firstName: e.firstName,
    lastName: e.lastName,
    department: e.department ?? null,
    designation: e.designation ?? null,
    employmentType: e.employmentType,
    dateOfJoining: e.dateOfJoining?.toISOString().split("T")[0] ?? null,
    status: e.status,
    phone: e.phone ?? null,
    personalEmail: e.personalEmail ?? null,
    gender: e.gender ?? null,
    dateOfBirth: e.dateOfBirth?.toISOString().split("T")[0] ?? null,
    addressLine1: e.addressLine1 ?? null,
    city: e.city ?? null,
    state: e.state ?? null,
    pincode: e.pincode ?? null,
    basicSalaryRupees: Number(e.basicSalaryPaise) / 100,
    annualCtcRupees: Number(e.annualCtcPaise) / 100,
    panNumber: e.panNumber ?? null,
    pfNumber: e.pfNumber ?? null,
    esiNumber: e.esiNumber ?? null,
    ifscCode: e.ifscCode ?? null,
    bankName: e.bankName ?? null,
    created_at: e.createdAt?.toISOString() ?? null,
  };
}

export class EmployeesController {
  constructor(private readonly repo: EmployeesRepository) {}

  list = async (req: Request, res: Response): Promise<void> => {
    const ctx = getRequestContext();
    if (!ctx?.companyId) throw new UnauthorizedError("Not authenticated");

    const page = Math.max(1, parseInt(String(req.query.page ?? "1"), 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(String(req.query.pageSize ?? "20"), 10) || 20));
    const sortField = String(req.query.sortField ?? "employeeCode");
    const sortOrder = req.query.sortOrder === "desc" ? ("desc" as const) : ("asc" as const);
    const search = req.query.search ? String(req.query.search) : undefined;
    const department = req.query.department ? String(req.query.department) : undefined;
    const status = req.query.status ? String(req.query.status) : undefined;

    const { employees, total } = await this.repo.list({
      companyId: ctx.companyId,
      page,
      pageSize,
      sortField,
      sortOrder,
      search,
      department,
      status,
    });

    res.json({ data: employees.map(serializeEmployee), total });
  };

  getOne = async (req: Request, res: Response): Promise<void> => {
    const ctx = getRequestContext();
    if (!ctx?.companyId) throw new UnauthorizedError("Not authenticated");

    const id = BigInt(String(req.params.id));
    const employee = await this.repo.getOne(ctx.companyId, id);
    if (!employee) { res.status(404).json({ error: { code: "NOT_FOUND", message: "Employee not found" } }); return; }

    res.json(serializeEmployee(employee));
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const ctx = getRequestContext();
    if (!ctx?.companyId || !ctx.userId) throw new UnauthorizedError("Not authenticated");

    const body = createEmployeeSchema.parse(req.body);

    const employee = await this.repo.create({
      companyId: ctx.companyId,
      createdBy: ctx.userId,
      workEmail: body.workEmail,
      password: body.password,
      firstName: body.firstName,
      lastName: body.lastName,
      dateOfBirth: body.dateOfBirth ? new Date(body.dateOfBirth) : undefined,
      gender: body.gender as Gender | undefined,
      phone: body.phone || undefined,
      personalEmail: body.personalEmail || undefined,
      addressLine1: body.addressLine1 || undefined,
      city: body.city || undefined,
      state: body.state || undefined,
      pincode: body.pincode || undefined,
      department: body.department || undefined,
      designation: body.designation || undefined,
      employmentType: body.employmentType as EmploymentType,
      dateOfJoining: new Date(body.dateOfJoining),
      status: body.status as EmployeeStatus,
      basicSalaryPaise: BigInt(body.basicSalaryRupees * 100),
      annualCtcPaise: BigInt(body.annualCtcRupees * 100),
      panNumber: body.panNumber || undefined,
      pfNumber: body.pfNumber || undefined,
      esiNumber: body.esiNumber || undefined,
      ifscCode: body.ifscCode || undefined,
      bankName: body.bankName || undefined,
    });

    res.status(201).json(serializeEmployee(employee));
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const ctx = getRequestContext();
    if (!ctx?.companyId || !ctx.userId) throw new UnauthorizedError("Not authenticated");

    const id = BigInt(String(req.params.id));
    const body = createEmployeeSchema.partial().parse(req.body);

    const employee = await this.repo.update(ctx.companyId, id, ctx.userId, {
      ...(body.firstName && { firstName: body.firstName }),
      ...(body.lastName && { lastName: body.lastName }),
      ...(body.dateOfBirth ? { dateOfBirth: new Date(body.dateOfBirth) } : {}),
      ...(body.gender ? { gender: body.gender as Gender } : {}),
      ...(body.phone !== undefined ? { phone: body.phone || undefined } : {}),
      ...(body.personalEmail !== undefined ? { personalEmail: body.personalEmail || undefined } : {}),
      ...(body.addressLine1 !== undefined ? { addressLine1: body.addressLine1 || undefined } : {}),
      ...(body.city !== undefined ? { city: body.city || undefined } : {}),
      ...(body.state !== undefined ? { state: body.state || undefined } : {}),
      ...(body.pincode !== undefined ? { pincode: body.pincode || undefined } : {}),
      ...(body.department !== undefined ? { department: body.department || undefined } : {}),
      ...(body.designation !== undefined ? { designation: body.designation || undefined } : {}),
      ...(body.employmentType ? { employmentType: body.employmentType as EmploymentType } : {}),
      ...(body.dateOfJoining ? { dateOfJoining: new Date(body.dateOfJoining) } : {}),
      ...(body.status ? { status: body.status as EmployeeStatus } : {}),
      ...(body.basicSalaryRupees !== undefined ? { basicSalaryPaise: BigInt(body.basicSalaryRupees * 100) } : {}),
      ...(body.panNumber !== undefined ? { panNumber: body.panNumber || undefined } : {}),
      ...(body.pfNumber !== undefined ? { pfNumber: body.pfNumber || undefined } : {}),
      ...(body.esiNumber !== undefined ? { esiNumber: body.esiNumber || undefined } : {}),
      ...(body.ifscCode !== undefined ? { ifscCode: body.ifscCode || undefined } : {}),
      ...(body.bankName !== undefined ? { bankName: body.bankName || undefined } : {}),
    });

    if (!employee) { res.status(404).json({ error: { code: "NOT_FOUND", message: "Employee not found" } }); return; }

    res.json(serializeEmployee(employee));
  };
}
