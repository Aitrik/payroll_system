import type { Request, Response } from "express";
import { z } from "zod";
import { currentCompanyId, currentUser } from "../common/context/request-context.js";
import { NotFoundError } from "../common/errors/app-error.js";
import { toRupees } from "../common/format.js";
import { publicIdParam } from "../common/http/request.js";
import type { PayrollRepository, RunDetail, RunSummary } from "./payroll.repository.js";

const generatePayrollSchema = z.object({
  financialYear: z.string().trim().min(1),
  period: z.string().trim().min(1),
});

function serializeRunSummary(run: RunSummary) {
  return {
    id: run.publicId,
    financialYear: run.financialYear,
    period: run.period,
    status: run.status,
    generatedAt: run.generatedAt.toISOString(),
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
    lines: run.lines.map((line) => ({
      id: line.id.toString(),
      employeeCode: line.employeeCode,
      employeeName: line.employeeName,
      department: line.department,
      designation: line.designation,
      basicSalaryRupees: toRupees(line.basicSalaryPaise),
      grossSalaryRupees: toRupees(line.grossSalaryPaise),
      deductionsRupees: toRupees(line.deductionsPaise),
      netSalaryRupees: toRupees(line.netSalaryPaise),
      generatedAt: line.createdAt.toISOString(),
      salaryComponents: line.salaryComponents.map((sc) => ({
        id: sc.id.toString(),
        componentId: sc.componentId?.toString() ?? null,
        componentName: sc.componentName,
        componentCode: sc.componentCode,
        componentType: sc.componentType,
        amountRupees: toRupees(sc.amountPaise),
      })),
    })),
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

  generate = async (req: Request, res: Response): Promise<void> => {
    const { companyId, userId } = currentUser();
    const body = generatePayrollSchema.parse(req.body);
    const run = await this.repo.generate({ companyId, generatedBy: userId, ...body });
    res.status(201).json({ data: serializeRunDetail(run) });
  };
}
