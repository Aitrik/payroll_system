import type { Request, Response } from "express";
import { z } from "zod";
import { currentCompanyId, currentUser } from "../common/context/request-context.js";
import { NotFoundError, ValidationError } from "../common/errors/app-error.js";
import { toIsoDate, toPaise, toRupees } from "../common/format.js";
import { publicIdParam, pageQuery, textQuery } from "../common/http/request.js";
import { isProfessionalTaxState, NO_PROFESSIONAL_TAX } from "../payroll/deductions/professional-tax.js";
import { loginActiveSchema, serializeLogin, type LoginChange, type LoginsRepository } from "../users/logins.js";
import type { EmployeeRecord, EmployeesRepository } from "./employees.repository.js";

const statusSchema = z.enum(["active", "probation", "on_leave", "terminated"]);

/** Lists show these with dots. Such a value must never replace the real one. */
const identityNumber = z.string().max(50).refine((v) => !v.includes("•"), "Enter the full number").optional();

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
  /** The last working day. Pay stops after it. */
  dateOfLeaving: z.union([z.literal(""), z.string().date()]).optional(),
  status: statusSchema.default("active"),
  /** For professional tax. Empty means the company's state. */
  workState: z.string().refine((s) => s === "" || s === NO_PROFESSIONAL_TAX || isProfessionalTaxState(s), "Unknown state").optional(),
  basicSalaryRupees: z.number().int().nonnegative().default(0),
  annualCtcRupees: z.number().int().nonnegative().default(0),
  panNumber: identityNumber,
  pfNumber: identityNumber,
  esiNumber: identityNumber,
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
    dateOfLeaving: e.dateOfLeaving && toIsoDate(e.dateOfLeaving),
    status: e.status,
    workState: e.workState,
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

function assertDates({ dateOfJoining, dateOfLeaving }: { dateOfJoining?: string; dateOfLeaving?: string }) {
  if (dateOfJoining && dateOfLeaving && dateOfLeaving < dateOfJoining) {
    throw new ValidationError("The last working day is before the joining date");
  }
}

type EmployeeInput = z.output<ReturnType<typeof createEmployeeSchema.partial>>;

/** Turns a request into columns. Fields left out stay out; an emptied optional field becomes null. */
function toColumns({ dateOfBirth, dateOfJoining, dateOfLeaving, basicSalaryRupees, annualCtcRupees, workEmail: _, password: __, ...rest }: EmployeeInput) {
  const columns = Object.fromEntries(
    Object.entries(rest).filter(([, value]) => value !== undefined).map(([key, value]) => [key, value || null]),
  ) as { [K in keyof typeof rest]: Exclude<(typeof rest)[K], ""> };
  return {
    ...columns,
    ...(dateOfBirth && { dateOfBirth: new Date(dateOfBirth) }),
    ...(dateOfJoining && { dateOfJoining: new Date(dateOfJoining) }),
    ...(dateOfLeaving !== undefined && { dateOfLeaving: dateOfLeaving ? new Date(dateOfLeaving) : null }),
    ...(basicSalaryRupees !== undefined && { basicSalaryPaise: toPaise(basicSalaryRupees) }),
    ...(annualCtcRupees !== undefined && { annualCtcPaise: toPaise(annualCtcRupees) }),
  };
}

export class EmployeesController {
  constructor(
    private readonly repo: EmployeesRepository,
    private readonly logins: LoginsRepository,
  ) {}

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

  login = async (req: Request, res: Response): Promise<void> => {
    const { companyId, userId } = await this.employeeLogin(req);
    const login = await this.logins.find(companyId, userId);
    if (!login) throw new NotFoundError("This employee has no login");
    res.json(serializeLogin(login));
  };

  resetPassword = async (req: Request, res: Response): Promise<void> => {
    const { temporaryPassword } = await this.logins.resetPassword(await this.employeeLogin(req));
    res.json({ temporaryPassword });
  };

  setLoginActive = async (req: Request, res: Response): Promise<void> => {
    const { active } = loginActiveSchema.parse(req.body);
    res.json(serializeLogin(await this.logins.setActive(await this.employeeLogin(req), active)));
  };

  private async employeeLogin(req: Request): Promise<LoginChange> {
    const { companyId, userId: actorId } = currentUser();
    const userId = await this.repo.loginIdOf(companyId, publicIdParam(req, "Employee"));
    return { companyId, actorId, userId, onlyRole: "employee" };
  }

  create = async (req: Request, res: Response): Promise<void> => {
    const { companyId, userId } = currentUser();
    const body = createEmployeeSchema.parse(req.body);
    assertDates(body);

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
    assertDates(body);

    const employee = await this.repo.update(companyId, id, userId, toColumns(body));
    if (!employee) throw new NotFoundError("Employee not found");

    res.json(serializeEmployee(employee));
  };
}
