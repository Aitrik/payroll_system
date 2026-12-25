import type { Request, Response } from "express";
import { PayAdjustmentKind } from "@prisma/client";
import { z } from "zod";
import { currentCompanyId, currentUser } from "../common/context/request-context.js";
import { NotFoundError } from "../common/errors/app-error.js";
import { toIsoDate, toPaise, toRupees } from "../common/format.js";
import { idSchema, publicIdParam } from "../common/http/request.js";
import type { OwnPayslip, PayrollRepository, PayslipEmployee, RunDetail, RunLine, RunSummary } from "./payroll.repository.js";

const generatePayrollSchema = z.object({
  financialYear: z.string().trim().min(1),
  period: z.string().trim().min(1),
});

const unpaidLeaveSchema = z.object({
  entries: z.array(z.object({ lineId: idSchema, days: z.number().min(0).max(31).multipleOf(0.5) })).min(1).max(5000),
});
const adjustmentsSchema = z.object({
  basedOn: z.string().datetime(),
  entries: z.array(z.object({
    lineId: idSchema,
    kind: z.nativeEnum(PayAdjustmentKind),
    label: z.string().trim().max(60).optional(),
    amountRupees: z.number().min(0.01).max(100_000_000),
  })).max(2000),
});
const unlockSchema = z.object({ reason: z.string().trim().min(3).max(500) });

function serializeLine({ employee, ...line }: RunLine & { employee?: PayslipEmployee }) {
  return {
    id: line.id.toString(),
    employeeCode: line.employeeCode,
    employeeName: line.employeeName,
    department: line.department,
    designation: line.designation,
    basicSalaryRupees: toRupees(line.basicSalaryPaise),
    grossSalaryRupees: toRupees(line.grossSalaryPaise),
    deductionsRupees: toRupees(line.deductionsPaise),
    netSalaryRupees: toRupees(line.netSalaryPaise),
    monthDays: line.monthDays,
    paidDays: line.paidDays?.toNumber() ?? null,
    unpaidLeaveDays: line.unpaidLeaveDays?.toNumber() ?? null,
    taxCheck: line.taxCheck,
    generatedAt: line.createdAt.toISOString(),
    employee: employee ? {
      dateOfJoining: toIsoDate(employee.dateOfJoining),
      panNumber: employee.panNumber,
      pfNumber: employee.pfNumber,
      esiNumber: employee.esiNumber,
      bankName: employee.bankName,
    } : null,
    salaryComponents: line.salaryComponents.map((sc) => ({
      id: sc.id.toString(),
      componentId: sc.componentId?.toString() ?? null,
      componentName: sc.componentName,
      componentCode: sc.componentCode,
      componentType: sc.componentType,
      amountRupees: toRupees(sc.amountPaise),
    })),
  };
}

function serializeRunSummary(run: RunSummary) {
  return {
    id: run.publicId,
    financialYear: run.financialYear,
    period: run.period,
    status: run.status,
    generatedAt: run.generatedAt.toISOString(),
    lockedAt: run.lockedAt?.toISOString() ?? null,
    employeeCount: run.employeeCount,
    totalGrossRupees: toRupees(run.totalGrossPaise),
    totalDeductionsRupees: toRupees(run.totalDeductionsPaise),
    totalNetRupees: toRupees(run.totalNetPaise),
  };
}

function serializeRunDetail(run: RunDetail) {
  return {
    ...serializeRunSummary(run),
    companyName: run.company.name,
    lines: run.lines.map(serializeLine),
    adjustments: run.adjustments.map(({ lineId, kind, label, amountPaise }) => ({
      lineId: lineId.toString(), kind, label, amountRupees: toRupees(amountPaise),
    })),
  };
}

/** The same shape as a run with one line, so the payslip and PDF look the same for everyone. */
function serializeOwnPayslip({ run, company, ...line }: OwnPayslip) {
  return {
    run: {
      id: run.publicId,
      companyName: company.name,
      period: run.period,
      financialYear: run.financialYear,
      status: run.status,
      generatedAt: run.generatedAt.toISOString(),
    },
    line: serializeLine(line),
  };
}

export class PayrollController {
  constructor(private readonly repo: PayrollRepository) {}

  list = async (_req: Request, res: Response): Promise<void> => {
    const companyId = currentCompanyId();
    const runs = await this.repo.list(companyId);
    res.json({ data: runs.map(serializeRunSummary) });
  };

  getOne = async (req: Request, res: Response): Promise<void> => {
    const companyId = currentCompanyId();
    const run = await this.repo.getOne(companyId, publicIdParam(req, "Payroll run"));
    if (!run) throw new NotFoundError("Payroll run not found");

    res.json({ data: serializeRunDetail(run) });
  };

  deleteRun = async (req: Request, res: Response): Promise<void> => {
    const companyId = currentCompanyId();
    await this.repo.deleteRun(companyId, publicIdParam(req, "Payroll run"));
    res.status(204).send();
  };

  recalculate = async (req: Request, res: Response): Promise<void> => {
    const { companyId, userId } = currentUser();
    const run = await this.repo.recalculate(companyId, publicIdParam(req, "Payroll run"), userId);
    res.json({ data: serializeRunDetail(run) });
  };

  /** Only a suggestion: nobody's pay changes until someone saves it as unpaid leave. */
  suggestUnpaidLeave = async (req: Request, res: Response): Promise<void> => {
    const suggestion = await this.repo.suggestUnpaidLeave(currentCompanyId(), publicIdParam(req, "Payroll run"));
    res.json({
      data: suggestion && {
        from: suggestion.from, to: suggestion.to,
        entries: suggestion.entries.map(({ lineId, days }) => ({ lineId: lineId.toString(), days })),
      },
    });
  };

  saveUnpaidLeave = async (req: Request, res: Response): Promise<void> => {
    const { companyId, userId } = currentUser();
    const { entries } = unpaidLeaveSchema.parse(req.body);
    const run = await this.repo.recalculate(companyId, publicIdParam(req, "Payroll run"), userId, { unpaidLeave: entries });
    res.json({ data: serializeRunDetail(run) });
  };

  saveAdjustments = async (req: Request, res: Response): Promise<void> => {
    const { companyId, userId } = currentUser();
    const { basedOn, entries } = adjustmentsSchema.parse(req.body);
    const run = await this.repo.recalculate(companyId, publicIdParam(req, "Payroll run"), userId, {
      adjustments: {
        basedOn: new Date(basedOn),
        entries: entries.map(({ amountRupees, label, ...e }) => ({ ...e, label: label || null, amountPaise: toPaise(amountRupees) })),
      },
    });
    res.json({ data: serializeRunDetail(run) });
  };

  lock = async (req: Request, res: Response): Promise<void> => {
    const { companyId, userId } = currentUser();
    const run = await this.repo.lock(companyId, publicIdParam(req, "Payroll run"), userId);
    res.json({ data: serializeRunSummary(run) });
  };

  unlock = async (req: Request, res: Response): Promise<void> => {
    const { companyId, userId } = currentUser();
    const { reason } = unlockSchema.parse(req.body);
    const run = await this.repo.unlock(companyId, publicIdParam(req, "Payroll run"), userId, reason);
    res.json({ data: serializeRunSummary(run) });
  };

  ownPayslips = async (_req: Request, res: Response): Promise<void> => {
    const { companyId, userId } = currentUser();
    res.json({ data: (await this.repo.listOwnPayslips(companyId, userId)).map(serializeOwnPayslip) });
  };

  generate = async (req: Request, res: Response): Promise<void> => {
    const { companyId, userId } = currentUser();
    const body = generatePayrollSchema.parse(req.body);
    const run = await this.repo.generate({ companyId, generatedBy: userId, ...body });
    res.status(201).json({ data: serializeRunDetail(run) });
  };
}
