import { z } from "zod";
import { isoDate, optionalNumber } from "@/shared/validators";
import { BASIC_CODE, CALCULATION_TYPES, hasOwnValue } from "../constants/calculation-types";
import { BASIC_ONLY } from "../constants/pay-options";

export const componentSchema = z.object({
  id: z.string(),
  name: z.string(),
  code: z.string(),
  type: z.enum(["earning", "deduction"]),
  calculationType: z.enum(CALCULATION_TYPES),
  defaultValue: z.number(),
  displayOrder: z.number(),
  isActive: z.boolean(),
  /** How many structures use it. */
  structureCount: z.number().optional(),
});
export type SalaryComponent = z.infer<typeof componentSchema>;

export const structureSchema = z.object({
  id: z.string(),
  name: z.string(),
  isDefault: z.boolean(),
  isActive: z.boolean(),
  /** How many people are paid by it now or later. */
  employeeCount: z.number().optional(),
  components: z.array(
    z.object({
      id: z.string(),
      salaryComponentId: z.string(),
      valueOverride: z.number().nullable(),
      displayOrder: z.number(),
      component: componentSchema,
    }),
  ),
});
export type SalaryStructure = z.infer<typeof structureSchema>;

export const assignmentSchema = z.object({
  id: z.string(),
  employeeId: z.string(),
  employeeCode: z.string(),
  employeeName: z.string(),
  department: z.string().nullable(),
  /** Null for Basic only, which has a monthly Basic instead of a CTC. */
  salaryStructureId: z.string().nullable(),
  structureName: z.string(),
  annualCtcRupees: z.number(),
  monthlyBasicRupees: z.number().nullable(),
  pfApplicable: z.boolean(),
  hasPf: z.boolean(),
  effectiveFrom: z.string(),
  effectiveTo: z.string().nullable(),
});
export type SalaryAssignment = z.infer<typeof assignmentSchema>;

export const employeeOptionSchema = z.object({
  id: z.string(),
  employeeCode: z.string(),
  name: z.string(),
  annualCtcRupees: z.number(),
  basicSalaryRupees: z.number(),
});
export type EmployeeOption = z.infer<typeof employeeOptionSchema>;

// ── forms: numbers are typed as text ──

export const componentFormSchema = z
  .object({
    name: z.string().trim().min(1, "Enter a name"),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_]{1,20}$/, "Use up to 20 letters, numbers or _"),
    type: z.enum(["earning", "deduction"]),
    calculationType: z.enum(CALCULATION_TYPES),
    defaultValue: optionalNumber,
  })
  .superRefine((v, ctx) => {
    if (hasOwnValue(v.calculationType)) {
      if (v.defaultValue === null) {
        ctx.addIssue({ code: "custom", path: ["defaultValue"], message: "Enter a value" });
      } else if (v.calculationType !== "flat" && v.defaultValue > 100) {
        ctx.addIssue({ code: "custom", path: ["defaultValue"], message: "A percentage can't be more than 100" });
      }
    }
    if (v.type === "earning" && v.code.startsWith(BASIC_CODE) && !["pct_of_ctc", "flat"].includes(v.calculationType)) {
      ctx.addIssue({
        code: "custom",
        path: ["calculationType"],
        message: "Basic must be a fixed amount or a % of CTC, because PF depends on it.",
      });
    }
  });
export type ComponentForm = z.output<typeof componentFormSchema>;

export const structureFormSchema = z.object({
  name: z.string().trim().min(1, "Enter a name"),
  isDefault: z.boolean(),
  components: z
    .array(z.object({ salaryComponentId: z.string(), valueOverride: optionalNumber }))
    .min(1, "Add at least one component"),
});
export type StructureForm = z.output<typeof structureFormSchema>;

/** The fields of `SalaryFields`, for any form that sets a salary. Use with `checkSalary`. */
export const salaryFields = {
  /** A structure's ID, BASIC_ONLY, or empty for no salary. */
  salaryStructureId: z.string(),
  annualCtcRupees: optionalNumber,
  monthlyBasicRupees: optionalNumber,
  pfApplicable: z.boolean(),
};
type SalaryFieldsSchema = z.ZodObject<typeof salaryFields>;
export type SalaryInput = z.input<SalaryFieldsSchema>;
export type SalaryValues = z.output<SalaryFieldsSchema>;

/** Asks for the amount that belongs to the chosen way of paying. */
export function checkSalary(v: SalaryValues, ctx: z.RefinementCtx): void {
  if (v.salaryStructureId === BASIC_ONLY) {
    if (!v.monthlyBasicRupees) ctx.addIssue({ code: "custom", path: ["monthlyBasicRupees"], message: "Enter the monthly Basic" });
  } else if (v.salaryStructureId && !v.annualCtcRupees) {
    ctx.addIssue({ code: "custom", path: ["annualCtcRupees"], message: "Enter the yearly CTC" });
  }
}

export const assignFormSchema = z
  .object({
    ...salaryFields,
    employeeId: z.string().min(1, "Choose an employee"),
    salaryStructureId: z.string().min(1, "Choose how they're paid"),
    effectiveFrom: isoDate("Choose a date"),
  })
  .superRefine(checkSalary);
export type AssignForm = z.output<typeof assignFormSchema>;
