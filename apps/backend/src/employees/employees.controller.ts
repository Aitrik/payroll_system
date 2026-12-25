import type { Request, Response } from "express";
import { z } from "zod";
import { can, currentCompanyId, currentUser } from "../common/context/request-context.js";
import { ForbiddenError, NotFoundError, ValidationError } from "../common/errors/app-error.js";
import { toIsoDate, toPaise, toRupees } from "../common/format.js";
import { idSchema, publicIdParam, pageQuery, textQuery } from "../common/http/request.js";
import { loginActiveSchema, serializeLogin, type LoginChange, type LoginsRepository } from "../users/logins.js";
import { typedEmployeeCode } from "./employee-code.js";
import type { EmployeeRecord, EmployeesRepository } from "./employees.repository.js";
import { maskPrivate } from "./private-fields.js";

const statusSchema = z.enum(["active", "probation", "on_leave", "terminated"]);

/** Lists show these with dots. Such a value must never replace the real one. */
const identityNumber = z.string().max(50).refine((v) => !v.includes("•"), "Enter the full number").optional();

const employeeSchema = z.object({
  /** Empty means the next one when adding, and no change when editing. */
  employeeCode: z.union([z.literal("").transform(() => undefined), typedEmployeeCode]).optional(),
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
  /** These two, like the department, must be names from the company's lists. */
  workLocation: z.string().optional(),
  basicSalaryRupees: z.number().int().nonnegative().default(0),
  annualCtcRupees: z.number().int().nonnegative().default(0),
  panNumber: identityNumber,
  pfNumber: identityNumber,
  esiNumber: identityNumber,
  ifscCode: z.string().optional(),
  bankName: z.string().optional(),
});
/** They get a new login, or keep the one they already have as HR or an admin. */
const loginSchema = z.union([
  z.object({ loginId: idSchema }),
  z.object({ workEmail: z.string().email(), password: z.string().min(8) }),
]);

/** What someone's role doesn't let them see is left out here, not only on the page. */
function serializeEmployee(record: EmployeeRecord) {
  const e = can("employees.manage") ? record : maskPrivate(record);
  const salary = can("salaries.view");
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
    workLocation: e.workLocation,
    phone: e.phone,
    personalEmail: e.personalEmail,
    gender: e.gender,
    dateOfBirth: e.dateOfBirth && toIsoDate(e.dateOfBirth),
    addressLine1: e.addressLine1,
    city: e.city,
    state: e.state,
    pincode: e.pincode,
    basicSalaryRupees: salary ? toRupees(e.basicSalaryPaise) : null,
    annualCtcRupees: salary ? toRupees(e.annualCtcPaise) : null,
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

function assertMaySetSalary({ basicSalaryRupees, annualCtcRupees }: { basicSalaryRupees?: number; annualCtcRupees?: number }) {
  if ((basicSalaryRupees || annualCtcRupees) && !can("salaries.manage")) throw new ForbiddenError("Your role doesn't allow setting salaries");
}

type EmployeeInput = z.output<ReturnType<typeof employeeSchema.partial>>;

/** Turns a request into columns. Fields left out stay out; an emptied optional field becomes null. */
function toColumns({ dateOfBirth, dateOfJoining, dateOfLeaving, basicSalaryRupees, annualCtcRupees, ...rest }: EmployeeInput) {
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

  names = async (_req: Request, res: Response): Promise<void> => {
    const employees = await this.repo.names(currentCompanyId());
    res.json({ data: employees.map((e) => ({ id: e.publicId, name: `${e.firstName} ${e.lastName}`.trim(), employeeCode: e.employeeCode, status: e.status })) });
  };

  list = async (req: Request, res: Response): Promise<void> => {
    const companyId = currentCompanyId();
    const { employees, total } = await this.repo.list({
      companyId,
      ...this.pageQuery(req),
      search: textQuery(req, "search"),
      department: textQuery(req, "department"),
      status: statusSchema.optional().catch(undefined).parse(req.query.status),
    });
    res.json({ data: employees.map(serializeEmployee), total });
  };

  /** The order would give salaries away to people who can't see them. */
  private pageQuery(req: Request) {
    const page = pageQuery(req, "employeeCode");
    return ["salary", "pf"].includes(page.sortField) && !can("salaries.view") ? { ...page, sortField: "employeeCode" } : page;
  }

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
    return { companyId, actorId, userId };
  }

  create = async (req: Request, res: Response): Promise<void> => {
    const { companyId, userId } = currentUser();
    const { employeeCode, ...body } = employeeSchema.parse(req.body);
    const login = loginSchema.parse(req.body);
    assertDates(body);
    assertMaySetSalary(body);
    if ("loginId" in login && !can("access.manage")) throw new ForbiddenError("Only a company admin can use an existing login");

    const employee = await this.repo.create({
      companyId,
      createdBy: userId,
      login,
      employeeCode,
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
    const body = employeeSchema.partial().parse(req.body);
    assertDates(body);
    // Left out by .partial() when the request doesn't mention them.
    assertMaySetSalary(body);

    const employee = await this.repo.update(companyId, id, userId, toColumns(body));
    if (!employee) throw new NotFoundError("Employee not found");

    res.json(serializeEmployee(employee));
  };
}
