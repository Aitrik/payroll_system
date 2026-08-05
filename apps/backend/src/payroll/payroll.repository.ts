import type { EmployeeStatus, Prisma } from "@prisma/client";
import type { DbClient } from "../common/database/prisma.js";
import { withTenant } from "../common/database/prisma.js";
import { ConflictError, ValidationError } from "../common/errors/app-error.js";

export interface GeneratePayrollRunOptions {
  companyId: bigint;
  generatedBy: bigint;
  financialYear: string;
  period: string;
}

interface ComputedComponent {
  componentId: bigint;
  componentName: string;
  componentCode: string;
  componentType: "earning" | "deduction";
  amountPaise: bigint;
}

const RUN_SUMMARY_SELECT = {
  id: true,
  financialYear: true,
  period: true,
  status: true,
  generatedAt: true,
  employeeCount: true,
  totalGrossPaise: true,
  totalDeductionsPaise: true,
  totalNetPaise: true,
} as const;

const RUN_DETAIL_SELECT = {
  ...RUN_SUMMARY_SELECT,
  company: {
    select: { name: true },
  },
  lines: {
    orderBy: { employeeCode: "asc" as const },
    select: {
      id: true,
      employeeId: true,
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
        orderBy: [{ componentType: "asc" as const }, { id: "asc" as const }],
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
} as const;

function parsePeriodRange(period: string) {
  if (!/^\d{6}$/.test(period)) {
    throw new ValidationError("Period must be in YYYYMM format");
  }

  const year = Number(period.slice(0, 4));
  const month = Number(period.slice(4, 6));

  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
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

// ── salary component computation ─────────────────────────────────────────────

function computeSalaryComponents(
  structureComponents: Array<{
    displayOrder: number;
    valueOverride: { toNumber(): number } | null;
    component: {
      id: bigint;
      name: string;
      code: string;
      type: string;
      calculationType: string;
      defaultValue: { toNumber(): number };
    };
  }>,
  annualCtcPaise: bigint,
): { components: ComputedComponent[]; grossPaise: bigint; deductionsPaise: bigint; basicPaise: bigint } {
  const monthlyCtcPaise = annualCtcPaise / 12n;
  const results: ComputedComponent[] = [];
  let basicPaise = 0n;
  let totalEarningsPaise = 0n;

  const sorted = [...structureComponents].sort((a, b) => a.displayOrder - b.displayOrder);

  const getValue = (sc: typeof sorted[0]) =>
    sc.valueOverride !== null ? sc.valueOverride.toNumber() : sc.component.defaultValue.toNumber();

  const push = (sc: typeof sorted[0], amountPaise: bigint) => {
    results.push({
      componentId: sc.component.id,
      componentName: sc.component.name,
      componentCode: sc.component.code,
      componentType: sc.component.type as "earning" | "deduction",
      amountPaise,
    });
  };

  // Pass 1: flat + pct_of_ctc earnings (includes Basic which must come first by displayOrder)
  for (const sc of sorted) {
    if (sc.component.type !== "earning") continue;
    const calc = sc.component.calculationType;
    if (calc === "residual" || calc === "pct_of_basic" || calc === "pct_of_gross") continue;

    const value = getValue(sc);
    let amt = 0n;

    if (calc === "pct_of_ctc") {
      amt = BigInt(Math.round(Number(monthlyCtcPaise) * value / 100));
      if (sc.component.code === "BASIC") basicPaise = amt;
    } else if (calc === "flat") {
      amt = BigInt(Math.round(value * 100)); // value stored in rupees
    }

    totalEarningsPaise += amt;
    push(sc, amt);
  }

  // Pass 2: pct_of_basic earnings (HRA etc.) — Basic must be set from Pass 1
  for (const sc of sorted) {
    if (sc.component.type !== "earning" || sc.component.calculationType !== "pct_of_basic") continue;
    const amt = BigInt(Math.round(Number(basicPaise) * getValue(sc) / 100));
    totalEarningsPaise += amt;
    push(sc, amt);
  }

  // Pass 3: residual earnings (Special Allowance = CTC - everything else)
  for (const sc of sorted) {
    if (sc.component.type !== "earning" || sc.component.calculationType !== "residual") continue;
    const amt = monthlyCtcPaise > totalEarningsPaise ? monthlyCtcPaise - totalEarningsPaise : 0n;
    totalEarningsPaise += amt;
    push(sc, amt);
  }

  const grossPaise = totalEarningsPaise;

  // Pass 4: deductions
  let totalDeductionsPaise = 0n;
  for (const sc of sorted) {
    if (sc.component.type !== "deduction") continue;
    const calc = sc.component.calculationType;
    const value = getValue(sc);
    let amt = 0n;

    if (calc === "statutory_pf") {
      const raw = BigInt(Math.round(Number(basicPaise) * 12 / 100));
      amt = raw > 180000n ? 180000n : raw; // capped at ₹1,800 = 180,000 paise
    } else if (calc === "flat") {
      amt = BigInt(Math.round(value * 100));
    } else if (calc === "pct_of_basic") {
      amt = BigInt(Math.round(Number(basicPaise) * value / 100));
    } else if (calc === "pct_of_gross") {
      amt = BigInt(Math.round(Number(grossPaise) * value / 100));
    }

    totalDeductionsPaise += amt;
    push(sc, amt);
  }

  return { components: results, grossPaise, deductionsPaise: totalDeductionsPaise, basicPaise };
}

// ── repository ────────────────────────────────────────────────────────────────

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

  async getOne(companyId: bigint, id: bigint) {
    return withTenant(this.db, companyId, async (tx) => {
      return tx.payrollRun.findFirst({
        where: { id, companyId },
        select: RUN_DETAIL_SELECT,
      });
    });
  }

  async deleteRun(companyId: bigint, id: bigint) {
    return withTenant(this.db, companyId, async (tx) => {
      const run = await tx.payrollRun.findFirst({ where: { id, companyId }, select: { id: true, status: true } });
      if (!run) throw new ValidationError("Payroll run not found");
      if (run.status === "approved") throw new ValidationError("Approved payroll runs cannot be deleted");
      await tx.payrollRun.delete({ where: { id } });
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
        orderBy: { effectiveFrom: "desc" },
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
      const assignmentMap = new Map<bigint, typeof assignments[0]>();
      for (const a of assignments) {
        if (!assignmentMap.has(a.employeeId)) {
          assignmentMap.set(a.employeeId, a);
        }
      }

      // Compute line data per employee
      const lines = employees.map((employee) => {
        const assignment = assignmentMap.get(employee.id);

        let basicSalaryPaise: bigint;
        let grossSalaryPaise: bigint;
        let deductionsPaise: bigint;
        let netSalaryPaise: bigint;
        let computedComponents: ComputedComponent[] = [];

        if (assignment) {
          const result = computeSalaryComponents(
            assignment.structure.components,
            assignment.annualCtcPaise,
          );
          computedComponents = result.components;
          basicSalaryPaise = result.basicPaise;
          grossSalaryPaise = result.grossPaise;
          deductionsPaise = result.deductionsPaise;
          netSalaryPaise = grossSalaryPaise - deductionsPaise;
        } else {
          // Fallback: employee's basicSalaryPaise with no deductions
          basicSalaryPaise = employee.basicSalaryPaise;
          grossSalaryPaise = employee.basicSalaryPaise;
          deductionsPaise = BigInt(0);
          netSalaryPaise = employee.basicSalaryPaise;
        }

        return {
          employee,
          companyId: opts.companyId,
          basicSalaryPaise,
          grossSalaryPaise,
          deductionsPaise,
          netSalaryPaise,
          computedComponents,
        };
      });

      const totals = lines.reduce(
        (acc, line) => {
          acc.totalGrossPaise += line.grossSalaryPaise;
          acc.totalDeductionsPaise += line.deductionsPaise;
          acc.totalNetPaise += line.netSalaryPaise;
          return acc;
        },
        {
          totalGrossPaise: BigInt(0),
          totalDeductionsPaise: BigInt(0),
          totalNetPaise: BigInt(0),
        },
      );

      // Create the run with all lines and their component breakdowns
      const run = await tx.payrollRun.create({
        data: {
          companyId: opts.companyId,
          financialYear: opts.financialYear,
          period: opts.period,
          status: "generated",
          generatedBy: opts.generatedBy,
          employeeCount: lines.length,
          totalGrossPaise: totals.totalGrossPaise,
          totalDeductionsPaise: totals.totalDeductionsPaise,
          totalNetPaise: totals.totalNetPaise,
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
