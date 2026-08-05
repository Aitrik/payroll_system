import type { Request, Response } from "express";
import { z } from "zod";
import { getRequestContext } from "../common/context/request-context.js";
import { NotFoundError, UnauthorizedError } from "../common/errors/app-error.js";
import type { PayrollRepository } from "./payroll.repository.js";

const generatePayrollSchema = z.object({
  financialYear: z.string().trim().min(1),
  period: z.string().trim().min(1),
});

function formatMoney(paise: bigint) {
  return Number(paise) / 100;
}

function serializeRunSummary(run: any) {
  return {
    id: run.id.toString(),
    financialYear: run.financialYear,
    period: run.period,
    status: run.status,
    generatedAt: run.generatedAt?.toISOString() ?? null,
    employeeCount: run.employeeCount,
    totalGrossRupees: formatMoney(run.totalGrossPaise),
    totalDeductionsRupees: formatMoney(run.totalDeductionsPaise),
    totalNetRupees: formatMoney(run.totalNetPaise),
  };
}

function serializeRunDetail(run: any) {
  return {
    ...serializeRunSummary(run),
    companyName: run.company?.name ?? null,
    lines: run.lines.map((line: any) => ({
      id: line.id.toString(),
      employeeId: line.employeeId.toString(),
      employeeCode: line.employeeCode,
      employeeName: line.employeeName,
      department: line.department ?? null,
      designation: line.designation ?? null,
      basicSalaryRupees: formatMoney(line.basicSalaryPaise),
      grossSalaryRupees: formatMoney(line.grossSalaryPaise),
      deductionsRupees: formatMoney(line.deductionsPaise),
      netSalaryRupees: formatMoney(line.netSalaryPaise),
      generatedAt: line.createdAt?.toISOString() ?? null,
      salaryComponents: (line.salaryComponents ?? []).map((sc: any) => ({
        id: sc.id.toString(),
        componentId: sc.componentId.toString(),
        componentName: sc.componentName,
        componentCode: sc.componentCode,
        componentType: sc.componentType,
        amountRupees: formatMoney(sc.amountPaise),
      })),
    })),
  };
}

export class PayrollController {
  constructor(private readonly repo: PayrollRepository) {}

  list = async (_req: Request, res: Response): Promise<void> => {
    const ctx = getRequestContext();
    if (!ctx?.companyId) throw new UnauthorizedError("Not authenticated");

    const runs = await this.repo.list(ctx.companyId);
    res.json({ data: runs.map(serializeRunSummary) });
  };

  getOne = async (req: Request, res: Response): Promise<void> => {
    const ctx = getRequestContext();
    if (!ctx?.companyId) throw new UnauthorizedError("Not authenticated");

    const run = await this.repo.getOne(ctx.companyId, BigInt(String(req.params.id)));
    if (!run) throw new NotFoundError("Payroll run not found");

    res.json({ data: serializeRunDetail(run) });
  };

  deleteRun = async (req: Request, res: Response): Promise<void> => {
    const ctx = getRequestContext();
    if (!ctx?.companyId) throw new UnauthorizedError("Not authenticated");
    await this.repo.deleteRun(ctx.companyId, BigInt(String(req.params.id)));
    res.status(204).send();
  };

  generate = async (req: Request, res: Response): Promise<void> => {
    const ctx = getRequestContext();
    if (!ctx?.companyId || !ctx.userId) throw new UnauthorizedError("Not authenticated");

    const body = generatePayrollSchema.parse(req.body);
    const run = await this.repo.generate({
      companyId: ctx.companyId,
      generatedBy: ctx.userId,
      financialYear: body.financialYear,
      period: body.period,
    });

    res.status(201).json({ data: serializeRunDetail(run) });
  };
}
