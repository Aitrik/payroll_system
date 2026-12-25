import type { ExcelColumn } from "@/shared/utils/excel";
import { financialYearOf } from "@/shared/utils/period";
import { payrollApi } from "../api/payroll.api";
import type { AdjustmentEntry, PayrollLine, PayrollRun, PayrollRunDetail } from "../schemas/payroll.schemas";

export const payrollService = {
  /** Newest month first. */
  async list(): Promise<PayrollRun[]> {
    return (await payrollApi.list()).data.sort((a, b) => b.period.localeCompare(a.period));
  },
  get: async (id: string) => (await payrollApi.get(id)).data,
  /** The financial year always follows from the month, so a month can't be run under the wrong year. */
  generate: async (period: string) =>
    (await payrollApi.generate({ period, financialYear: financialYearOf(period) })).data,
  recalculate: async (id: string) => (await payrollApi.recalculate(id)).data,
  saveUnpaidLeave: async ({ id, entries }: { id: string; entries: { lineId: string; days: number }[] }) =>
    (await payrollApi.saveUnpaidLeave(id, entries)).data,
  suggestedLeave: async (id: string) => (await payrollApi.suggestedLeave(id)).data,
  saveAdjustments: async ({ id, ...body }: { id: string; basedOn: string; entries: AdjustmentEntry[] }) =>
    (await payrollApi.saveAdjustments(id, body)).data,
  confirm: async (id: string) => (await payrollApi.confirm(id)).data,
  reopen: async ({ id, reason }: { id: string; reason: string }) => (await payrollApi.reopen(id, reason)).data,
  /** Newest month first. */
  ownPayslips: async () => (await payrollApi.ownPayslips()).data,
  remove: payrollApi.remove,
};

/** Without someone's own note, so "Bonus (Diwali)" and "Bonus" are added up together. */
const totalName = (c: PayrollLine["salaryComponents"][number]) =>
  c.componentCode === NO_SALARY ? "Basic (no salary set)" : c.componentCode.startsWith("ADJ_") ? c.componentName.replace(/ \(.*\)$/, "") : c.componentName;

const NO_SALARY = "NO_SALARY";
/** Paid the Basic on the employee record, because no salary was set. */
export const hasNoSalary = (line: PayrollLine) =>
  line.salaryComponents.length === 0 || line.salaryComponents.some((c) => c.componentCode === NO_SALARY);

export type ComponentTotal = { key: string; label: string; value: number };

/** Adds up each payslip component over the whole run, in payslip order. */
export function componentTotals(run: PayrollRunDetail, type: "earning" | "deduction"): ComponentTotal[] {
  const totals = new Map<string, ComponentTotal>();
  const add = (key: string, label: string, value: number) => {
    const total = totals.get(key) ?? { key, label, value: 0 };
    total.value += value;
    totals.set(key, total);
  };
  for (const line of run.lines) {
    for (const component of line.salaryComponents) {
      if (component.componentType === type) add(component.componentCode, totalName(component), component.amountRupees);
    }
    // Employees with no salary set are paid the Basic on their record, with no components.
    if (type === "earning" && line.salaryComponents.length === 0) add("__basic_only__", "Basic (no salary set)", line.grossSalaryRupees);
  }
  return [...totals.values()].filter((total) => total.value > 0);
}

/** Percentage change, or undefined when there is nothing to compare with. */
export function percentChange(current: number, previous: number | undefined): number | undefined {
  return previous ? ((current - previous) / previous) * 100 : undefined;
}

export interface LineIssue {
  tone: "danger" | "warning";
  label: string;
}

/** "16 of 31", or null when the payslip has no days. */
export const paidDaysText = (line: PayrollLine) => (line.paidDays === null ? null : `${line.paidDays} of ${line.monthDays}`);

/** Problems to look at before paying someone. */
export function lineIssue(line: PayrollLine): LineIssue | null {
  if (line.netSalaryRupees < 0) return { tone: "danger", label: "Deductions too high" };
  if (line.netSalaryRupees === 0) return { tone: "danger", label: "No pay" };
  if (hasNoSalary(line)) return { tone: "warning", label: "No salary set" };
  if (line.taxCheck) return { tone: "warning", label: "Check income tax" };
  return null;
}

/** One column for each payslip component used in the run, so the file shows how everyone's pay was made up. */
export function runExcelColumns(run: PayrollRunDetail): ExcelColumn<PayrollLine>[] {
  const components = new Map<string, string>();
  for (const type of ["earning", "deduction"] as const) {
    for (const line of run.lines) {
      for (const c of line.salaryComponents) if (c.componentType === type) components.set(c.componentCode, totalName(c));
    }
  }
  return [
    { header: "Employee code", value: (l) => l.employeeCode },
    { header: "Name", value: (l) => l.employeeName, width: 26 },
    { header: "Department", value: (l) => l.department },
    { header: "Designation", value: (l) => l.designation, width: 22 },
    ...[...components].map(([code, name]): ExcelColumn<PayrollLine> => ({
      header: `${name} (₹)`,
      value: (l) => l.salaryComponents.filter((c) => c.componentCode === code).reduce((sum, c) => sum + c.amountRupees, 0),
      type: "rupees",
    })),
    { header: "Days in month", value: (l) => l.monthDays },
    { header: "Paid days", value: (l) => l.paidDays },
    { header: "Unpaid leave", value: (l) => l.unpaidLeaveDays },
    { header: "Gross pay (₹)", value: (l) => l.grossSalaryRupees, type: "rupees" },
    { header: "Deductions (₹)", value: (l) => l.deductionsRupees, type: "rupees" },
    { header: "Net pay (₹)", value: (l) => l.netSalaryRupees, type: "rupees" },
  ];
}
