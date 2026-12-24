import { z } from "zod";

export const runSummarySchema = z.object({
  id: z.string(),
  financialYear: z.string(),
  period: z.string(),
  status: z.enum(["generated", "locked"]),
  generatedAt: z.string().nullable(),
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

export const runDetailSchema = runSummarySchema.extend({
  companyName: z.string().nullable(),
  lines: z.array(runLineSchema),
});
export type PayrollRunDetail = z.infer<typeof runDetailSchema>;

export const runPayrollFormSchema = z.object({ month: z.string(), year: z.string() });
