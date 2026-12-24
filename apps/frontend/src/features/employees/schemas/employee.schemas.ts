import { z } from "zod";
import { checkSalary, salaryFields } from "@/features/salary-structure";
import { isoDate, optionalCode, requiredText } from "@/shared/validators";

const nullableText = z.string().nullable();

export const employeeSchema = z.object({
  id: z.string(),
  employeeCode: z.string(),
  name: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  department: nullableText,
  designation: nullableText,
  employmentType: z.enum(["full_time", "part_time", "contract", "intern"]),
  dateOfJoining: nullableText,
  dateOfLeaving: nullableText,
  workState: nullableText,
  status: z.enum(["active", "probation", "on_leave", "terminated"]),
  phone: nullableText,
  personalEmail: nullableText,
  gender: z.enum(["male", "female", "other"]).nullable(),
  dateOfBirth: nullableText,
  addressLine1: nullableText,
  city: nullableText,
  state: nullableText,
  pincode: nullableText,
  basicSalaryRupees: z.number(),
  annualCtcRupees: z.number(),
  /** Lists show only the end of these three. A single employee has them in full. */
  panNumber: nullableText,
  pfNumber: nullableText,
  esiNumber: nullableText,
  ifscCode: nullableText,
  bankName: nullableText,
  created_at: nullableText,
});
export type Employee = z.infer<typeof employeeSchema>;

const text = z.string().trim();

const profileFields = {
  firstName: requiredText("Enter the first name"),
  lastName: requiredText("Enter the last name"),
  dateOfBirth: text,
  gender: z.enum(["", "male", "female", "other"]),
  phone: text.refine((v) => v === "" || /^\+?[\d\s-]{8,15}$/.test(v), "Enter a valid phone number"),
  personalEmail: z.union([z.literal(""), text.email("Enter a valid email")]),
  addressLine1: text,
  city: text,
  state: text,
  pincode: text.refine((v) => v === "" || /^\d{6}$/.test(v), "A PIN code has 6 digits"),
  department: text,
  designation: text,
  employmentType: employeeSchema.shape.employmentType,
  dateOfJoining: isoDate("Choose the joining date"),
  /** Only asked when editing. */
  dateOfLeaving: text,
  workState: text,
  status: employeeSchema.shape.status,
  panNumber: optionalCode(/^[A-Z]{5}\d{4}[A-Z]$/, "A PAN looks like ABCDE1234F"),
  pfNumber: text,
  esiNumber: text,
  bankName: text,
  ifscCode: optionalCode(/^[A-Z]{4}0[A-Z0-9]{6}$/, "An IFSC looks like HDFC0001234"),
};

export const editEmployeeSchema = z
  .object(profileFields)
  .superRefine((e, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", path: ["dateOfLeaving"], message });
    if (e.status === "terminated" && !e.dateOfLeaving) issue("Enter their last working day, so their last pay is right");
    if (e.dateOfLeaving && e.dateOfLeaving < e.dateOfJoining) issue("This is before the joining date");
  });
export type EditEmployeeForm = z.output<typeof editEmployeeSchema>;

export const newEmployeeSchema = z
  .object({
    ...profileFields,
    workEmail: text.email("Enter a valid work email"),
    password: z.string().min(8, "Use at least 8 characters"),
    ...salaryFields,
  })
  .superRefine(checkSalary);
export type NewEmployeeForm = z.output<typeof newEmployeeSchema>;
