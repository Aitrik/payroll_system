import type { Request, Response } from "express";
import { z } from "zod";
import { currentCompanyId, currentUser } from "../common/context/request-context.js";
import { NotFoundError } from "../common/errors/app-error.js";
import { toIsoDate, toPaise, toRupees } from "../common/format.js";
import { publicIdParam, pageQuery, textQuery } from "../common/http/request.js";
import type { EmployeeRecord, EmployeesRepository } from "./employees.repository.js";

const statusSchema = z.enum(["active", "probation", "on_leave", "terminated"]);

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
  status: statusSchema.default("active"),
  basicSalaryRupees: z.number().int().nonnegative().default(0),
  annualCtcRupees: z.number().int().nonnegative().default(0),
  panNumber: z.string().optional(),
  pfNumber: z.string().optional(),
  esiNumber: z.string().optional(),
  ifscCode: z.string().optional(),
  bankName: z.string().optional(),
});

function serializeEmployee(e: EmployeeRecord) {
  return {
    id: e.publicId,
    employeeCode: e.employeeCode,
    name: `${e.firstName} ${e.lastName}`,
    firstName: e.firstName,
    lastName: e.lastName,
    department: e.department,
    designation: e.designation,
    employmentType: e.employmentType,
    dateOfJoining: toIsoDate(e.dateOfJoining),
    status: e.status,
    phone: e.phone,
    personalEmail: e.personalEmail,
    gender: e.gender,
    dateOfBirth: e.dateOfBirth && toIsoDate(e.dateOfBirth),
    addressLine1: e.addressLine1,
    city: e.city,
    state: e.state,
    pincode: e.pincode,
    basicSalaryRupees: toRupees(e.basicSalaryPaise),
    annualCtcRupees: toRupees(e.annualCtcPaise),
    panNumber: e.panNumber,
    pfNumber: e.pfNumber,
    esiNumber: e.esiNumber,
    ifscCode: e.ifscCode,
    bankName: e.bankName,
    created_at: e.createdAt.toISOString(),
  };
}

type EmployeeInput = z.output<ReturnType<typeof createEmployeeSchema.partial>>;

/** Turns a request into columns. Fields left out stay out; an emptied optional field becomes null. */
function toColumns({ dateOfBirth, dateOfJoining, basicSalaryRupees, annualCtcRupees, workEmail: _, password: __, ...rest }: EmployeeInput) {
  const columns = Object.fromEntries(
    Object.entries(rest).filter(([, value]) => value !== undefined).map(([key, value]) => [key, value || null]),
  ) as { [K in keyof typeof rest]: Exclude<(typeof rest)[K], ""> };
  return {
    ...columns,
    ...(dateOfBirth && { dateOfBirth: new Date(dateOfBirth) }),
    ...(dateOfJoining && { dateOfJoining: new Date(dateOfJoining) }),
    ...(basicSalaryRupees !== undefined && { basicSalaryPaise: toPaise(basicSalaryRupees) }),
    ...(annualCtcRupees !== undefined && { annualCtcPaise: toPaise(annualCtcRupees) }),
  };
}

export class EmployeesController {
  constructor(private readonly repo: EmployeesRepository) {}

  list = async (req: Request, res: Response): Promise<void> => {
    const companyId = currentCompanyId();
    const { employees, total } = await this.repo.list({
      companyId,
      ...pageQuery(req, "employeeCode"),
      search: textQuery(req, "search"),
      department: textQuery(req, "department"),
      status: statusSchema.optional().catch(undefined).parse(req.query.status),
    });
    res.json({ data: employees.map(serializeEmployee), total });
  };

  getOne = async (req: Request, res: Response): Promise<void> => {
    const companyId = currentCompanyId();
    const id = publicIdParam(req, "Employee");
    const employee = await this.repo.getOne(companyId, id);
    if (!employee) throw new NotFoundError("Employee not found");

    res.json(serializeEmployee(employee));
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const { companyId, userId } = currentUser();
    const body = createEmployeeSchema.parse(req.body);

    const employee = await this.repo.create({
      companyId,
      createdBy: userId,
      workEmail: body.workEmail,
      password: body.password,
      profile: {
        ...toColumns(body),
        firstName: body.firstName,
        lastName: body.lastName,
        dateOfJoining: new Date(body.dateOfJoining),
      },
    });
    res.status(201).json(serializeEmployee(employee));
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const { companyId, userId } = currentUser();
    const id = publicIdParam(req, "Employee");
    const body = createEmployeeSchema.partial().parse(req.body);

    const employee = await this.repo.update(companyId, id, userId, toColumns(body));
    if (!employee) throw new NotFoundError("Employee not found");

    res.json(serializeEmployee(employee));
  };
}
