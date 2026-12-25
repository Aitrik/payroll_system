import type { PayAdjustmentKind, Prisma } from "@prisma/client";
import { AttendanceRepository } from "../attendance/attendance.repository.js";
import { can, currentUser, refuseOwn } from "../common/context/request-context.js";
import type { DbClient } from "../common/database/prisma.js";
import { withTenant } from "../common/database/prisma.js";
import { ConflictError, NotFoundError, ValidationError } from "../common/errors/app-error.js";
import { toIsoDate } from "../common/format.js";
import { unsealPrivate } from "../employees/private-fields.js";
import type { Adjustment } from "./adjustments.js";
import { esiPeriodStart } from "./deductions/esi.js";
import { isTaxed } from "./deductions/income-tax.js";
import { completePayslip, type PayslipInput } from "./payslip-calculation.js";
import { earnedPart, paidDaysOf } from "./paid-days.js";
import { payFromBasicOnly, payFromStructure, type Pay } from "./payroll-calculation.js";

export interface GeneratePayrollRunOptions {
  companyId: bigint;
  generatedBy: bigint;
  financialYear: string;
  period: string;
}

export interface UnpaidLeaveEntry {
  /** The payslip in the draft it is for. */
  lineId: bigint;
  /** Whole or half days. 0 removes it. */
  days: number;
}

export interface AdjustmentEntry extends Adjustment {
  lineId: bigint;
}

export interface DraftChanges {
  unpaidLeave?: UnpaidLeaveEntry[];
  /** `basedOn` is when the draft on the user's screen was worked out. */
  adjustments?: { basedOn: Date; entries: AdjustmentEntry[] };
}

const STALE = "This payroll has changed since you opened it. Load the page again.";
const RUN_TIMEOUT = 30_000;

const RUN_SUMMARY_SELECT = {
  publicId: true,
  financialYear: true,
  period: true,
  status: true,
  generatedAt: true,
  lockedAt: true,
  employeeCount: true,
  totalGrossPaise: true,
  totalDeductionsPaise: true,
  totalNetPaise: true,
} satisfies Prisma.PayrollRunSelect;
export type RunSummary = Prisma.PayrollRunGetPayload<{ select: typeof RUN_SUMMARY_SELECT }>;

const LINE_SELECT = {
  id: true,
  employeeCode: true,
  employeeName: true,
  department: true,
  designation: true,
  basicSalaryPaise: true,
  grossSalaryPaise: true,
  deductionsPaise: true,
  netSalaryPaise: true,
  monthDays: true,
  paidDays: true,
  unpaidLeaveDays: true,
  taxCheck: true,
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
} satisfies Prisma.PayrollRunLineSelect;
export type RunLine = Prisma.PayrollRunLineGetPayload<{ select: typeof LINE_SELECT }>;

const RUN_DETAIL_SELECT = {
  ...RUN_SUMMARY_SELECT,
  company: {
    select: { name: true },
  },
  lines: {
    orderBy: { employeeCode: "asc" },
    select: { ...LINE_SELECT, employeeId: true },
  },
} satisfies Prisma.PayrollRunSelect;
/** One payslip with what its header needs. Never the run's totals: those are other people's pay. */
const OWN_PAYSLIP_SELECT = {
  ...LINE_SELECT,
  employeeId: true,
  company: { select: { name: true } },
  run: { select: { publicId: true, period: true, financialYear: true, status: true, generatedAt: true } },
} satisfies Prisma.PayrollRunLineSelect;
type StoredPayslip = Prisma.PayrollRunLineGetPayload<{ select: typeof OWN_PAYSLIP_SELECT }>;

/** Printed on payslips. Read from the employee record, so it is up to date rather than as it was that month. */
const PAYSLIP_EMPLOYEE_SELECT = {
  dateOfJoining: true, panNumber: true, pfNumber: true, esiNumber: true, bankName: true,
} satisfies Prisma.EmployeeSelect;
export type PayslipEmployee = Prisma.EmployeeGetPayload<{ select: typeof PAYSLIP_EMPLOYEE_SELECT }>;
export type OwnPayslip = StoredPayslip & { employee?: PayslipEmployee };

type StoredRun = Prisma.PayrollRunGetPayload<{ select: typeof RUN_DETAIL_SELECT }>;
/** A run with its employees' details, and the one-off items behind it matched to their payslips. */
export type RunDetail = Omit<StoredRun, "lines"> & {
  lines: (StoredRun["lines"][number] & { employee?: PayslipEmployee })[];
  adjustments: { lineId: bigint; kind: PayAdjustmentKind; label: string | null; amountPaise: bigint }[];
};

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

/** April to March, so each month has exactly one financial year. */
function assertFinancialYear(financialYear: string, monthStart: Date) {
  const year = monthStart.getUTCFullYear() - (monthStart.getUTCMonth() < 3 ? 1 : 0);
  if (financialYear !== `${year}-${year + 1}`) throw new ValidationError(`This month is in financial year ${year}-${year + 1}`);
}

export class PayrollRepository {
  /** The key reads PAN, PF and ESI numbers. */
  constructor(private readonly db: DbClient, private readonly key: Buffer) {}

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
      const run = await tx.payrollRun.findFirst({ where: { publicId, companyId }, select: RUN_DETAIL_SELECT });
      return run && this.withDetails(tx, companyId, run);
    });
  }

  async deleteRun(companyId: bigint, publicId: string) {
    return withTenant(this.db, companyId, async (tx) => {
      const run = await tx.payrollRun.findFirst({ where: { publicId, companyId }, select: { id: true, status: true } });
      if (!run) throw new NotFoundError("Payroll run not found");
      if (run.status === "locked") throw new ValidationError("A confirmed payroll cannot be deleted. Reopen it first.");
      await tx.payrollRun.delete({ where: { id: run.id } });
    });
  }

  /** Makes the run final and shows its payslips to the employees in it. */
  async lock(companyId: bigint, publicId: string, userId: bigint) {
    return withTenant(this.db, companyId, async (tx) => {
      const { id } = await this.requireRun(tx, companyId, publicId);
      const owing = await tx.payrollRunLine.findFirst({
        where: { companyId, payrollRunId: id, netSalaryPaise: { lt: 0 } }, select: { employeeName: true },
      });
      if (owing) throw new ValidationError(`${owing.employeeName}'s deductions are more than their pay. Fix that before confirming it.`);
      const { count } = await tx.payrollRun.updateMany({
        where: { id, companyId, status: "generated" },
        data: { status: "locked", lockedAt: new Date(), lockedBy: userId },
      });
      if (count === 0) throw new ConflictError("This payroll is already confirmed");
      await tx.auditLog.create({
        data: { companyId, actorId: userId, action: "payroll.lock", entityType: "payroll_run", entityId: publicId },
      });
      return tx.payrollRun.findFirstOrThrow({ where: { id, companyId }, select: RUN_SUMMARY_SELECT });
    });
  }

  /** Back to a draft. Employees can't see its payslips until it is locked again. */
  async unlock(companyId: bigint, publicId: string, userId: bigint, reason: string) {
    return withTenant(this.db, companyId, async (tx) => {
      const { id } = await this.requireRun(tx, companyId, publicId);
      const { count } = await tx.payrollRun.updateMany({
        where: { id, companyId, status: "locked" },
        data: { status: "generated", lockedAt: null, lockedBy: null },
      });
      if (count === 0) throw new ConflictError("This payroll isn't confirmed");
      await tx.auditLog.create({
        data: { companyId, actorId: userId, action: "payroll.unlock", entityType: "payroll_run", entityId: publicId, after: { reason } },
      });
      return tx.payrollRun.findFirstOrThrow({ where: { id, companyId }, select: RUN_SUMMARY_SELECT });
    });
  }

  /** The signed-in person's own payslips, newest first. Only from locked runs. */
  async listOwnPayslips(companyId: bigint, userId: bigint) {
    return withTenant(this.db, companyId, async (tx) => {
      const own = await tx.employee.findMany({ where: { companyId, userId }, select: { id: true } });
      const payslips = await tx.payrollRunLine.findMany({
        where: { companyId, employeeId: { in: own.map((e) => e.id) }, run: { status: "locked" } },
        orderBy: { run: { period: "desc" } },
        select: OWN_PAYSLIP_SELECT,
      });
      return this.withEmployees(tx, companyId, payslips);
    });
  }

  private async withEmployees<T extends { employeeId: bigint }>(tx: Prisma.TransactionClient, companyId: bigint, lines: T[]) {
    const employees = await tx.employee.findMany({
      where: { companyId, id: { in: lines.map((l) => l.employeeId) } },
      select: { id: true, ...PAYSLIP_EMPLOYEE_SELECT },
    });
    const byId = new Map(employees.map((e) => [e.id, unsealPrivate(e, this.key)]));
    return lines.map((line) => ({ ...line, employee: byId.get(line.employeeId) }));
  }

  private async withDetails(tx: Prisma.TransactionClient, companyId: bigint, run: StoredRun): Promise<RunDetail> {
    const items = await tx.payAdjustment.findMany({ where: { companyId, period: run.period }, orderBy: { id: "asc" } });
    const lineOf = new Map(run.lines.map((l) => [l.employeeId, l.id]));
    return {
      ...run,
      lines: await this.withEmployees(tx, companyId, run.lines),
      adjustments: items.flatMap(({ employeeId, kind, label, amountPaise }) => {
        const lineId = lineOf.get(employeeId);
        return lineId ? [{ lineId, kind, label, amountPaise }] : [];
      }),
    };
  }

  private async requireRun(tx: Prisma.TransactionClient, companyId: bigint, publicId: string) {
    const run = await tx.payrollRun.findFirst({ where: { publicId, companyId }, select: { id: true } });
    if (!run) throw new NotFoundError("Payroll run not found");
    return run;
  }

  async generate({ companyId, generatedBy, financialYear, period }: GeneratePayrollRunOptions) {
    assertFinancialYear(financialYear, parsePeriodRange(period).start);
    return withTenant(this.db, companyId, async (tx) => {
      const existing = await tx.payrollRun.findFirst({ where: { companyId, period }, select: { id: true } });
      if (existing) throw new ConflictError("Payroll has already been generated for this month");
      return this.createRun(tx, { companyId, generatedBy, financialYear, period });
    }, RUN_TIMEOUT);
  }

  /** The unpaid days attendance shows for each payslip in a run. Null when the company doesn't use attendance that month. */
  async suggestUnpaidLeave(companyId: bigint, publicId: string) {
    return withTenant(this.db, companyId, async (tx) => {
      const { id } = await this.requireRun(tx, companyId, publicId);
      const { period, lines } = await tx.payrollRun.findFirstOrThrow({
        where: { id, companyId }, select: { period: true, lines: { select: { id: true, employeeId: true } } },
      });
      const { start, end } = parsePeriodRange(period);
      const found = await new AttendanceRepository(this.db)
        .unpaidInMonth(tx, companyId, lines.map((l) => l.employeeId), toIsoDate(start), toIsoDate(end));
      if (!found) return null;
      // Their own is left out for people who may not change it anyway.
      const mayChange = (employeeId: bigint) => can("access.manage") || found.ownerOf.get(employeeId) !== currentUser().userId;
      return {
        from: found.from, to: found.to,
        entries: lines.flatMap((l) => {
          const days = found.unpaidOf.get(l.employeeId);
          return days !== undefined && mayChange(l.employeeId) ? [{ lineId: l.id, days }] : [];
        }),
      };
    });
  }

  /** Works a draft out again with today's salaries and dates, after saving the changes given. */
  async recalculate(companyId: bigint, publicId: string, userId: bigint, { unpaidLeave = [], adjustments }: DraftChanges = {}) {
    return withTenant(this.db, companyId, async (tx) => {
      const { id } = await this.requireRun(tx, companyId, publicId);
      const { period, financialYear } = await tx.payrollRun.findFirstOrThrow({ where: { id, companyId } });
      if (unpaidLeave.length > 0) await this.saveUnpaidLeave(tx, { companyId, runId: id, period, userId, entries: unpaidLeave });

      if (adjustments) await this.saveAdjustments(tx, { companyId, runId: id, period, userId, ...adjustments });

      const { count } = await tx.payrollRun.deleteMany({ where: { id, companyId, status: "generated" } });
      if (count === 0) throw new ConflictError("This payroll is confirmed. Reopen it before changing it.");
      const run = await this.createRun(tx, { companyId, generatedBy: userId, financialYear, period, publicId });
      const owing = adjustments && run.lines.find((l) => l.netSalaryPaise < 0n);
      if (owing) throw new ValidationError(`${owing.employeeName}'s deductions would be more than their pay for the month`);
      return run;
    }, RUN_TIMEOUT);
  }

  /** Replaces the one-off items of everyone in this run. */
  private async saveAdjustments(
    tx: Prisma.TransactionClient,
    opts: { companyId: bigint; runId: bigint; period: string; userId: bigint; basedOn: Date; entries: AdjustmentEntry[] },
  ) {
    const { companyId, period } = opts;
    const run = await tx.payrollRun.findFirstOrThrow({
      where: { id: opts.runId, companyId },
      select: { generatedAt: true, lines: { select: { id: true, employeeId: true } } },
    });
    // The whole list is replaced, so an old copy of the page must not undo someone else's work.
    if (run.generatedAt.getTime() !== opts.basedOn.getTime()) throw new ConflictError(STALE);
    const employeeOf = new Map(run.lines.map((l) => [l.id, l.employeeId]));
    const data = opts.entries.map(({ lineId, ...entry }) => {
      const employeeId = employeeOf.get(lineId);
      if (!employeeId) throw new ConflictError(STALE);
      return { ...entry, companyId, period, employeeId, createdBy: opts.userId };
    });
    const where = { companyId, period, employeeId: { in: [...employeeOf.values()] } };
    await this.refuseOwnAdjustments(tx, where, opts.userId, data);
    await tx.payAdjustment.deleteMany({ where });
    await tx.payAdjustment.createMany({ data });
  }

  /** The list holds everyone's items, so only a change to the person's own ones is refused. */
  private async refuseOwnAdjustments(
    tx: Prisma.TransactionClient, where: Prisma.PayAdjustmentWhereInput & { companyId: bigint }, userId: bigint, after: (Adjustment & { employeeId: bigint })[],
  ) {
    const own = await tx.employee.findFirst({ where: { companyId: where.companyId, userId }, select: { id: true } });
    if (!own) return;
    const before = await tx.payAdjustment.findMany({ where: { AND: [where, { employeeId: own.id }] } });
    const text = (items: Adjustment[]) => items.map((a) => `${a.kind} ${a.amountPaise} ${a.label ?? ""}`).sort().join("\n");
    if (text(before) !== text(after.filter((a) => a.employeeId === own.id))) refuseOwn(userId, "bonuses and deductions");
  }

  private async saveUnpaidLeave(
    tx: Prisma.TransactionClient,
    opts: { companyId: bigint; runId: bigint; period: string; userId: bigint; entries: UnpaidLeaveEntry[] },
  ) {
    const { companyId, period } = opts;
    const lines = await tx.payrollRunLine.findMany({
      where: { companyId, payrollRunId: opts.runId, id: { in: opts.entries.map((e) => e.lineId) } },
      select: { id: true, employeeId: true, employeeName: true },
    });
    const employees = await tx.employee.findMany({
      where: { companyId, id: { in: lines.map((l) => l.employeeId) } },
      select: { id: true, dateOfJoining: true, dateOfLeaving: true, userId: true },
    });
    for (const { lineId, days } of opts.entries) {
      const line = lines.find((l) => l.id === lineId);
      const employee = employees.find((e) => e.id === line?.employeeId);
      if (!line || !employee) throw new ConflictError(STALE);
      refuseOwn(employee.userId, "unpaid leave");
      const { employedDays } = paidDaysOf(parsePeriodRange(period), employee.dateOfJoining, employee.dateOfLeaving, 0);
      if (days > employedDays) {
        throw new ValidationError(`${line.employeeName} was employed for ${employedDays} days this month, so unpaid leave can't be ${days}`);
      }
      const key = { companyId, period, employeeId: employee.id };
      if (days === 0) await tx.unpaidLeave.deleteMany({ where: key });
      else {
        const data = { days, updatedBy: opts.userId };
        await tx.unpaidLeave.upsert({ where: { companyId_period_employeeId: key }, create: { ...key, ...data }, update: data });
      }
    }
  }

  private async createRun(tx: Prisma.TransactionClient, opts: GeneratePayrollRunOptions & { publicId?: string }) {
    const { companyId, period } = opts;
    const month = parsePeriodRange(period);

    const employees = await tx.employee.findMany({
      where: {
        companyId,
        dateOfJoining: { lte: month.end },
        // Someone who left during the month is still paid for the days before.
        OR: [
          { dateOfLeaving: { gte: month.start } },
          { dateOfLeaving: null, status: { in: ["active", "probation", "on_leave"] } },
        ],
      },
      orderBy: { employeeCode: "asc" },
      select: {
        id: true,
        employeeCode: true,
        firstName: true,
        lastName: true,
        department: true,
        designation: true,
        basicSalaryPaise: true,
        dateOfJoining: true,
        dateOfLeaving: true,
        gender: true,
        dateOfBirth: true,
        workLocationEntry: { select: { state: true } },
        panNumber: true,
      },
    });
    if (employees.length === 0) throw new ValidationError("No eligible employees found for the selected period");

    const assignments = await tx.employeeSalaryAssignment.findMany({
      where: {
        companyId,
        employeeId: { in: employees.map((e) => e.id) },
        effectiveFrom: { lte: month.end },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: month.start } }],
      },
      // Oldest first, so the newest ends up in the map, also when two start on the same day.
      orderBy: [{ effectiveFrom: "asc" }, { id: "asc" }],
      include: { structure: { include: { components: { orderBy: { displayOrder: "asc" }, include: { component: true } } } } },
    });
    const salaryOf = new Map(assignments.map((a) => [a.employeeId, a]));
    const leave = await tx.unpaidLeave.findMany({ where: { companyId, period }, select: { employeeId: true, days: true } });
    const leaveOf = new Map(leave.map((l) => [l.employeeId, l.days.toNumber()]));

    const company = await tx.company.findUniqueOrThrow({
      where: { id: companyId }, select: { esiEnabled: true, tdsEnabled: true, professionalTaxState: true },
    });
    const adjustmentsOf = Map.groupBy(
      await tx.payAdjustment.findMany({ where: { companyId, period }, orderBy: { id: "asc" } }), (a) => a.employeeId,
    );
    const ids = employees.map((e) => e.id);
    const coveredByEsi = company.esiEnabled ? await this.coveredByEsi(tx, companyId, ids, period) : new Set<bigint>();
    const year = company.tdsEnabled ? await this.taxYearSoFar(tx, companyId, ids, opts.financialYear, period) : null;

    const lines = employees.map((employee) => {
      const days = paidDaysOf(month, employee.dateOfJoining, employee.dateOfLeaving, leaveOf.get(employee.id) ?? 0);
      const salary = salaryOf.get(employee.id);
      const full = { ...days, paidDays: days.monthDays };
      let pay: Pay;
      let fullGrossPaise: bigint;
      if (salary?.structure) {
        pay = payFromStructure(salary.structure.components, salary.annualCtcPaise, period, days);
        fullGrossPaise = payFromStructure(salary.structure.components, salary.annualCtcPaise, period, full).grossPaise;
      } else if (salary?.monthlyBasicPaise) {
        pay = payFromBasicOnly(salary.monthlyBasicPaise, salary.pfApplicable, period, days);
        fullGrossPaise = salary.monthlyBasicPaise;
      } else {
        // No salary set: the Basic on the employee's record, with no deductions.
        fullGrossPaise = employee.basicSalaryPaise;
        const basic = earnedPart(employee.basicSalaryPaise, days);
        pay = { components: [], basicPaise: basic, grossPaise: basic, deductionsPaise: 0n };
      }

      const tax = year?.of(employee.id);
      let tds: PayslipInput["tds"] = null;
      let taxCheck = false;
      if (year && tax && tax.method === "fixed") tds = { method: "fixed", amountPaise: tax.fixedMonthlyPaise };
      if (year && tax && tax.method === "automatic") {
        const laterMonthsPaise = year.laterMonths.map((m) =>
          earnedPart(fullGrossPaise, paidDaysOf(m, employee.dateOfJoining, employee.dateOfLeaving, 0)),
        );
        tds = { ...tax, method: "automatic", laterMonthsPaise, hasPan: !!employee.panNumber };
        // They worked earlier this year, but no payslip or saved figure says for how much.
        taxCheck = !tax.saved && employee.dateOfJoining < tax.knownFrom && tax.knownFrom > year.start && isTaxed((Number(fullGrossPaise) / 100) * 12);
      }
      const slip = completePayslip({
        pay, fullGrossPaise, paidDays: days.paidDays, period, tds,
        adjustments: adjustmentsOf.get(employee.id) ?? [],
        esi: company.esiEnabled ? { coveredEarlier: coveredByEsi.has(employee.id) } : null,
        professionalTax: company.professionalTaxState
          ? { state: employee.workLocationEntry?.state ?? company.professionalTaxState, gender: employee.gender, dateOfBirth: employee.dateOfBirth }
          : null,
      });
      return { employee, days, pay: slip, taxCheck };
    });
    const total = (amount: (pay: Pay) => bigint) => lines.reduce((sum, { pay }) => sum + amount(pay), 0n);

    const run = await tx.payrollRun.create({
      data: {
        companyId,
        publicId: opts.publicId,
        financialYear: opts.financialYear,
        period,
        status: "generated",
        generatedBy: opts.generatedBy,
        employeeCount: lines.length,
        totalGrossPaise: total((p) => p.grossPaise),
        totalDeductionsPaise: total((p) => p.deductionsPaise),
        totalNetPaise: total((p) => p.grossPaise - p.deductionsPaise),
      },
      select: { id: true },
    });

    // Two statements for all payslips together, however many employees there are.
    const saved = await tx.payrollRunLine.createManyAndReturn({
      data: lines.map(({ employee, days, pay, taxCheck }) => ({
        companyId,
        payrollRunId: run.id,
        employeeId: employee.id,
        employeeCode: employee.employeeCode,
        employeeName: `${employee.firstName} ${employee.lastName}`.trim(),
        department: employee.department,
        designation: employee.designation,
        basicSalaryPaise: pay.basicPaise,
        grossSalaryPaise: pay.grossPaise,
        deductionsPaise: pay.deductionsPaise,
        netSalaryPaise: pay.grossPaise - pay.deductionsPaise,
        monthDays: days.monthDays,
        paidDays: days.paidDays,
        unpaidLeaveDays: days.unpaidLeaveDays,
        taxablePaise: pay.taxablePaise,
        taxCheck,
      })),
      select: { id: true, employeeId: true },
    });
    const lineIdOf = new Map(saved.map((l) => [l.employeeId, l.id]));
    await tx.payrollLineSalaryComponent.createMany({
      data: lines.flatMap(({ employee, pay }) =>
        pay.components.map((component) => ({ ...component, companyId, payrollLineId: lineIdOf.get(employee.id)! })),
      ),
    });

    return this.withDetails(
      tx, companyId, await tx.payrollRun.findFirstOrThrow({ where: { id: run.id, companyId }, select: RUN_DETAIL_SELECT }),
    );
  }

  /** Who already paid ESI earlier in the same contribution period. */
  private async coveredByEsi(tx: Prisma.TransactionClient, companyId: bigint, employeeIds: bigint[], period: string) {
    const lines = await tx.payrollRunLine.findMany({
      where: {
        companyId, employeeId: { in: employeeIds },
        run: { period: { gte: esiPeriodStart(period), lt: period } },
        salaryComponents: { some: { componentCode: "ESI" } },
      },
      select: { employeeId: true },
    });
    return new Set(lines.map((l) => l.employeeId));
  }

  /** What each person earned and paid in tax earlier in the financial year, and the months still to come. */
  private async taxYearSoFar(tx: Prisma.TransactionClient, companyId: bigint, employeeIds: bigint[], financialYear: string, period: string) {
    const firstPeriod = `${financialYear.slice(0, 4)}04`;
    const start = parsePeriodRange(firstPeriod).start;
    const details = new Map(
      (await tx.employeeTaxDetails.findMany({ where: { companyId, financialYear, employeeId: { in: employeeIds } } })).map((d) => [d.employeeId, d]),
    );
    const earlier = Map.groupBy(
      await tx.payrollRunLine.findMany({
        where: { companyId, employeeId: { in: employeeIds }, run: { period: { gte: firstPeriod, lt: period } } },
        select: {
          employeeId: true, taxablePaise: true, grossSalaryPaise: true, run: { select: { period: true } },
          salaryComponents: { where: { componentCode: "TDS", componentType: "deduction" }, select: { amountPaise: true } },
        },
      }),
      (l) => l.employeeId,
    );
    const laterMonths: { start: Date; end: Date }[] = [];
    const month = parsePeriodRange(period).start;
    while (month.getUTCMonth() !== 2) {
      month.setUTCMonth(month.getUTCMonth() + 1);
      laterMonths.push(parsePeriodRange(`${month.getUTCFullYear()}${String(month.getUTCMonth() + 1).padStart(2, "0")}`));
    }
    const sum = (values: bigint[]) => values.reduce((a, b) => a + b, 0n);
    const of = (employeeId: bigint) => {
      const saved = details.get(employeeId);
      const lines = earlier.get(employeeId) ?? [];
      const firstKnown = [...lines.map((l) => l.run.period), period].sort()[0];
      return {
        saved: !!saved,
        method: saved?.method ?? ("automatic" as const),
        fixedMonthlyPaise: saved?.fixedMonthlyPaise ?? 0n,
        earlierIncomePaise: (saved?.earlierIncomePaise ?? 0n) + sum(lines.map((l) => l.taxablePaise ?? l.grossSalaryPaise)),
        earlierTdsPaise: (saved?.earlierTdsPaise ?? 0n) + sum(lines.flatMap((l) => l.salaryComponents.map((c) => c.amountPaise))),
        knownFrom: parsePeriodRange(firstKnown).start,
      };
    };
    return { start, laterMonths, of };
  }
}
