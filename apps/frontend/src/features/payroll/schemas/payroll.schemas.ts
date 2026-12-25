import { z } from "zod";
import { ADJUSTMENT_KINDS } from "../constants";

type AdjustmentKind = (typeof ADJUSTMENT_KINDS)[number]["value"];

export const runSummarySchema = z.object({
  id: z.string(),
  financialYear: z.string(),
  period: z.string(),
  status: z.enum(["generated", "locked"]),
  generatedAt: z.string(),
  lockedAt: z.string().nullable(),
  employeeCount: z.number(),
  totalGrossRupees: z.number(),
  totalDeductionsRupees: z.number(),
  totalNetRupees: z.number(),
});
export type PayrollRun = z.infer<typeof runSummarySchema>;

export const runLineSchema = z.object({
  id: z.string(),
  employeeCode: z.string(),
  employeeName: z.string(),
  department: z.string().nullable(),
  designation: z.string().nullable(),
  basicSalaryRupees: z.number(),
  grossSalaryRupees: z.number(),
  deductionsRupees: z.number(),
  netSalaryRupees: z.number(),
  /** Empty on payslips made before pay followed the days worked. */
  monthDays: z.number().nullable(),
  paidDays: z.number().nullable(),
  unpaidLeaveDays: z.number().nullable(),
  /** Earlier pay this year is unknown, so the income tax may be too low. */
  taxCheck: z.boolean(),
  /** Printed on the PDF. Null when the employee record is gone. */
  employee: z
    .object({
      dateOfJoining: z.string(),
      panNumber: z.string().nullable(),
      pfNumber: z.string().nullable(),
      esiNumber: z.string().nullable(),
      bankName: z.string().nullable(),
    })
    .nullable(),
  salaryComponents: z.array(
    z.object({
      id: z.string(),
      componentName: z.string(),
      componentCode: z.string(),
      componentType: z.enum(["earning", "deduction"]),
      amountRupees: z.number(),
    }),
  ),
});
export type PayrollLine = z.infer<typeof runLineSchema>;

const adjustmentKind = z.enum(ADJUSTMENT_KINDS.map((k) => k.value) as [AdjustmentKind, ...AdjustmentKind[]]);

export const runDetailSchema = runSummarySchema.extend({
  companyName: z.string().nullable(),
  lines: z.array(runLineSchema),
  /** One-off items, each for one payslip. */
  adjustments: z.array(z.object({ lineId: z.string(), kind: adjustmentKind, label: z.string().nullable(), amountRupees: z.number() })),
});
export type PayrollRunDetail = z.infer<typeof runDetailSchema>;

/** What a payslip shows about its run. An employee's own payslips have only this, without company totals. */
const payslipRunSchema = runDetailSchema.pick({ id: true, period: true, financialYear: true, status: true, generatedAt: true, companyName: true });
export type PayslipRun = z.infer<typeof payslipRunSchema>;
export const ownPayslipSchema = z.object({ run: payslipRunSchema, line: runLineSchema });
export type OwnPayslip = z.infer<typeof ownPayslipSchema>;

export const reopenFormSchema = z.object({ reason: z.string().trim().min(3, "Say why it needs to be reopened").max(500) });
export const suggestedLeaveSchema = z.object({
  data: z.object({ from: z.string(), to: z.string(), entries: z.array(z.object({ lineId: z.string(), days: z.number() })) }).nullable(),
});
export const unpaidLeaveFormSchema = z.object({
  days: z.record(
    z
      .string()
      .trim()
      .regex(/^(\d{1,2}(\.[05])?)?$/, "Enter whole or half days")
      .refine((v) => Number(v) <= 31, "A month has at most 31 days")
      .transform(Number),
  ),
});
export const adjustmentsFormSchema = z.object({
  items: z.array(
    z.object({
      lineId: z.string().min(1, "Choose a person"),
      kind: adjustmentKind,
      amountRupees: z
        .string()
        .trim()
        .regex(/^\d{1,9}(\.\d{1,2})?$/, "Enter an amount, such as 5000")
        .transform(Number)
        .refine((v) => v > 0, "Enter more than 0"),
      label: z.string().trim().max(60),
    }),
  ),
});
export type AdjustmentEntry = z.output<typeof adjustmentsFormSchema>["items"][number];
export const runPayrollFormSchema = z.object({ month: z.string(), year: z.string() });
