import type { EmployeeStatus, Prisma } from "@prisma/client";
import type { DbClient } from "../common/database/prisma.js";
import { withTenant } from "../common/database/prisma.js";
import { ConflictError, NotFoundError, ValidationError } from "../common/errors/app-error.js";
import { payFromBasicOnly, payFromStructure, type Pay } from "./payroll-calculation.js";

export interface GeneratePayrollRunOptions {
  companyId: bigint;
  generatedBy: bigint;
  financialYear: string;
  period: string;
}

const RUN_SUMMARY_SELECT = {
  publicId: true,
  financialYear: true,
  period: true,
  status: true,
  generatedAt: true,
  employeeCount: true,
  totalGrossPaise: true,
  totalDeductionsPaise: true,
  totalNetPaise: true,
} satisfies Prisma.PayrollRunSelect;
export type RunSummary = Prisma.PayrollRunGetPayload<{ select: typeof RUN_SUMMARY_SELECT }>;

const RUN_DETAIL_SELECT = {
  ...RUN_SUMMARY_SELECT,
  company: {
    select: { name: true },
  },
  lines: {
    orderBy: { employeeCode: "asc" },
    select: {
      id: true,
      employeeCode: true,
      employeeName: true,
      department: true,
      designation: true,
      basicSalaryPaise: true,
      grossSalaryPaise: true,
      deductionsPaise: true,
      netSalaryPaise: true,
      createdAt: true,
      salaryComponents: {
        orderBy: [{ componentType: "asc" }, { id: "asc" }],
        select: {
          id: true,
          componentId: true,
          componentName: true,
          componentCode: true,
          componentType: true,
          amountPaise: true,
        },
      },
    },
  },
} satisfies Prisma.PayrollRunSelect;
export type RunDetail = Prisma.PayrollRunGetPayload<{ select: typeof RUN_DETAIL_SELECT }>;

function parsePeriodRange(period: string) {
  if (!/^\d{6}$/.test(period)) {
    throw new ValidationError("Period must be in YYYYMM format");
  }

  const year = Number(period.slice(0, 4));
  const month = Number(period.slice(4, 6));

  if (month < 1 || month > 12) {
    throw new ValidationError("Period must contain a valid month");
  }

  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 0));

  return { start, end };
}

function assertFinancialYear(financialYear: string) {
  if (!/^\d{4}-\d{4}$/.test(financialYear)) {
    throw new ValidationError("Financial year must be in YYYY-YYYY format");
  }
}

export class PayrollRepository {
  constructor(private readonly db: DbClient) {}

  async list(companyId: bigint) {
    return withTenant(this.db, companyId, async (tx) => {
      return tx.payrollRun.findMany({
        where: { companyId },
        orderBy: [{ period: "desc" }, { generatedAt: "desc" }],
        select: RUN_SUMMARY_SELECT,
      });
    });
  }

  async getOne(companyId: bigint, publicId: string) {
    return withTenant(this.db, companyId, async (tx) => {
      return tx.payrollRun.findFirst({
        where: { publicId, companyId },
        select: RUN_DETAIL_SELECT,
      });
    });
  }

  async deleteRun(companyId: bigint, publicId: string) {
    return withTenant(this.db, companyId, async (tx) => {
      const run = await tx.payrollRun.findFirst({ where: { publicId, companyId }, select: { id: true, status: true } });
      if (!run) throw new NotFoundError("Payroll run not found");
      if (run.status === "locked") throw new ValidationError("Locked payroll runs cannot be deleted");
      await tx.payrollRun.delete({ where: { id: run.id } });
    });
  }

  async generate(opts: GeneratePayrollRunOptions) {
    assertFinancialYear(opts.financialYear);
    const { start, end } = parsePeriodRange(opts.period);

    return withTenant(this.db, opts.companyId, async (tx) => {
      const existing = await tx.payrollRun.findFirst({
        where: {
          companyId: opts.companyId,
          financialYear: opts.financialYear,
          period: opts.period,
        },
        select: { id: true },
      });

      if (existing) {
        throw new ConflictError("Payroll has already been generated for this financial year and period");
      }

      const eligibleStatuses: EmployeeStatus[] = ["active", "probation", "on_leave"];
      const employees = await tx.employee.findMany({
        where: {
          companyId: opts.companyId,
          status: { in: eligibleStatuses },
          dateOfJoining: { lte: end },
          OR: [
            { dateOfLeaving: null },
            { dateOfLeaving: { gte: start } },
          ],
        },
        orderBy: [{ employeeCode: "asc" }],
        select: {
          id: true,
          employeeCode: true,
          firstName: true,
          lastName: true,
          department: true,
          designation: true,
          basicSalaryPaise: true,
        },
      });

      if (employees.length === 0) {
        throw new ValidationError("No eligible employees found for the selected period");
      }

      // Load salary assignments for all employees in this run
      const assignments = await tx.employeeSalaryAssignment.findMany({
        where: {
          companyId: opts.companyId,
          employeeId: { in: employees.map((e) => e.id) },
          effectiveFrom: { lte: end },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: start } }],
        },
        // The newest wins, also when two salaries start on the same day.
        orderBy: [{ effectiveFrom: "desc" }, { id: "desc" }],
        include: {
          structure: {
            include: {
              components: {
                orderBy: { displayOrder: "asc" },
                include: { component: true },
              },
            },
          },
        },
      });

      // Key: employeeId → latest assignment
      const assignmentMap = new Map<bigint, (typeof assignments)[number]>();
      for (const a of assignments) {
        if (!assignmentMap.has(a.employeeId)) {
          assignmentMap.set(a.employeeId, a);
        }
      }

      // Compute line data per employee
      const lines = employees.map((employee) => {
        const assignment = assignmentMap.get(employee.id);

        let pay: Pay;
        if (assignment?.structure) {
          pay = payFromStructure(assignment.structure.components, assignment.annualCtcPaise, opts.period);
        } else if (assignment?.monthlyBasicPaise) {
          pay = payFromBasicOnly(assignment.monthlyBasicPaise, assignment.pfApplicable, opts.period);
        } else {
          // No salary set: the Basic on the employee's record, with no deductions.
          const basic = employee.basicSalaryPaise;
          pay = { components: [], basicPaise: basic, grossPaise: basic, deductionsPaise: 0n };
        }

        return {
          employee,
          companyId: opts.companyId,
          basicSalaryPaise: pay.basicPaise,
          grossSalaryPaise: pay.grossPaise,
          deductionsPaise: pay.deductionsPaise,
          netSalaryPaise: pay.grossPaise - pay.deductionsPaise,
          computedComponents: pay.components,
        };
      });

      const total = (amount: (line: (typeof lines)[number]) => bigint) => lines.reduce((sum, line) => sum + amount(line), 0n);

      // Create the run with all lines and their component breakdowns
      const run = await tx.payrollRun.create({
        data: {
          companyId: opts.companyId,
          financialYear: opts.financialYear,
          period: opts.period,
          status: "generated",
          generatedBy: opts.generatedBy,
          employeeCount: lines.length,
          totalGrossPaise: total((l) => l.grossSalaryPaise),
          totalDeductionsPaise: total((l) => l.deductionsPaise),
          totalNetPaise: total((l) => l.netSalaryPaise),
          lines: {
            create: lines.map((l) => ({
              companyId: opts.companyId,
              employeeId: l.employee.id,
              employeeCode: l.employee.employeeCode,
              employeeName: `${l.employee.firstName} ${l.employee.lastName}`.trim(),
              department: l.employee.department,
              designation: l.employee.designation,
              basicSalaryPaise: l.basicSalaryPaise,
              grossSalaryPaise: l.grossSalaryPaise,
              deductionsPaise: l.deductionsPaise,
              netSalaryPaise: l.netSalaryPaise,
              salaryComponents: {
                create: l.computedComponents.map((c) => ({
                  companyId: opts.companyId,
                  componentId: c.componentId,
                  componentName: c.componentName,
                  componentCode: c.componentCode,
                  componentType: c.componentType,
                  amountPaise: c.amountPaise,
                })),
              },
            })),
          },
        },
        select: RUN_DETAIL_SELECT,
      });

      return run;
    });
  }
}
