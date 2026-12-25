import { z } from "zod";
import { isoDate, requiredText } from "@/shared/validators";

const name = requiredText("Enter a name").pipe(z.string().max(100, "Use up to 100 characters"));

export const designationSchema = z.object({ id: z.string(), name: z.string(), employeeCount: z.number() });
export type Designation = z.infer<typeof designationSchema>;
export const designationFormSchema = z.object({ name });

export const workLocationSchema = designationSchema.extend({
  /** For professional tax. Null means the company's state, and "NONE" no tax. */
  state: z.string().nullable(),
});
export type WorkLocation = z.infer<typeof workLocationSchema>;
export const workLocationFormSchema = z.object({ name, state: z.string() });

export const holidaySchema = z.object({ id: z.string(), name: z.string(), date: z.string() });
export type Holiday = z.infer<typeof holidaySchema>;
export const holidayFormSchema = z.object({ name, date: isoDate("Choose the date") });

export const leaveTypeSchema = z.object({ id: z.string(), name: z.string(), code: z.string(), paid: z.boolean() });
export type LeaveType = z.infer<typeof leaveTypeSchema>;
export const leaveTypeFormSchema = z.object({
  name,
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,4}$/, "Use 1 to 4 letters or digits"),
  paid: z.boolean(),
});

export const setupSchema = z.object({
  /** 0 is Sunday, 6 is Saturday. */
  daysOff: z.array(z.number()),
  alternateSaturdaysOff: z.boolean(),
  employeeCodePrefix: z.string(),
  employeeCodeDigits: z.number(),
  nextEmployeeCode: z.string(),
  /** Null while attendance is off. */
  attendanceFrom: z.string().nullable(),
});
export type Setup = z.infer<typeof setupSchema>;
export type SetupChange = Partial<Omit<Setup, "nextEmployeeCode">>;

export const weekFormSchema = z
  .object({
    attendanceOn: z.boolean(),
    attendanceFrom: z.string(),
    daysOff: z.array(z.number()).max(6, "Leave at least one working day"),
    alternateSaturdaysOff: z.boolean(),
  })
  .refine((v) => !v.attendanceOn || v.attendanceFrom, { path: ["attendanceFrom"], message: "Choose the first day" });

export const codeFormSchema = z.object({
  employeeCodePrefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9/_-]{0,10}$/, "Use up to 10 letters, digits, or - _ /"),
  employeeCodeDigits: z.string().transform(Number),
});
