import { z } from "zod";
import { optionalNumber } from "@/shared/validators";

export const deductionSettingsSchema = z.object({
  isSet: z.boolean(),
  esiEnabled: z.boolean(),
  tdsEnabled: z.boolean(),
  professionalTaxState: z.string().nullable(),
  states: z.array(z.object({ code: z.string(), name: z.string() })),
});
export type DeductionSettings = z.infer<typeof deductionSettingsSchema>;

export const settingsFormSchema = z.object({ esiEnabled: z.boolean(), tdsEnabled: z.boolean(), professionalTaxState: z.string() });
export type SettingsForm = z.output<typeof settingsFormSchema>;

const method = z.enum(["automatic", "fixed", "none"]);
export const employeeTaxSchema = z.object({
  isSet: z.boolean(),
  method,
  fixedMonthlyRupees: z.number(),
  earlierIncomeRupees: z.number(),
  earlierTdsRupees: z.number(),
});
export type EmployeeTax = z.infer<typeof employeeTaxSchema>;

export const taxFormSchema = z
  .object({ method, fixedMonthlyRupees: optionalNumber, earlierIncomeRupees: optionalNumber, earlierTdsRupees: optionalNumber })
  .superRefine((v, ctx) => {
    if (v.method === "fixed" && !v.fixedMonthlyRupees) {
      ctx.addIssue({ code: "custom", path: ["fixedMonthlyRupees"], message: "Enter the monthly amount" });
    }
    if ((v.earlierTdsRupees ?? 0) > (v.earlierIncomeRupees ?? 0)) {
      ctx.addIssue({ code: "custom", path: ["earlierTdsRupees"], message: "This is more than the salary it came from" });
    }
  });
export type TaxForm = z.output<typeof taxFormSchema>;
