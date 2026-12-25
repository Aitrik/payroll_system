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
  workLocation: nullableText,
  status: z.enum(["active", "probation", "on_leave", "terminated"]),
  phone: nullableText,
  personalEmail: nullableText,
  gender: z.enum(["male", "female", "other"]).nullable(),
  dateOfBirth: nullableText,
  addressLine1: nullableText,
  city: nullableText,
  state: nullableText,
  pincode: nullableText,
  /** Null for people who may not see salaries. */
  basicSalaryRupees: z.number().nullable(),
  annualCtcRupees: z.number().nullable(),
  /** Lists show only the end of these three. A single employee has them in full. */
  panNumber: nullableText,
  pfNumber: nullableText,
  esiNumber: nullableText,
  ifscCode: nullableText,
  bankName: nullableText,
  created_at: nullableText,
});
export type Employee = z.infer<typeof employeeSchema>;

/** Enough to choose someone in a dropdown. */
export const employeeNameSchema = employeeSchema.pick({ id: true, name: true, employeeCode: true, status: true });

const text = z.string().trim();

const employeeCode = text.refine((v) => v === "" || /^[A-Za-z0-9][A-Za-z0-9/_.-]{0,29}$/.test(v), "Use up to 30 letters, digits, or - _ / . and no spaces");

const profileFields = {
  employeeCode,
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
  workLocation: text,
  status: employeeSchema.shape.status,
  panNumber: optionalCode(/^[A-Z]{5}\d{4}[A-Z]$/, "A PAN looks like ABCDE1234F"),
  pfNumber: text,
  esiNumber: text,
  bankName: text,
  ifscCode: optionalCode(/^[A-Z]{4}0[A-Z0-9]{6}$/, "An IFSC looks like HDFC0001234"),
};

export const editEmployeeSchema = z
  .object({ ...profileFields, employeeCode: employeeCode.refine((v) => v !== "", "Enter the employee code") })
  .superRefine((e, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", path: ["dateOfLeaving"], message });
    if (e.status === "terminated" && !e.dateOfLeaving) issue("Enter their last working day, so their last pay is right");
    if (e.dateOfLeaving && e.dateOfLeaving < e.dateOfJoining) issue("This is before the joining date");
  });
export type EditEmployeeForm = z.output<typeof editEmployeeSchema>;

export const newEmployeeSchema = z
  .object({
    ...profileFields,
    /** An existing login to use. Empty means a new one, with the email and password. */
    loginId: z.string(),
    workEmail: text,
    password: z.string(),
    ...salaryFields,
  })
  .superRefine(checkSalary)
  .superRefine((e, ctx) => {
    if (e.loginId) return;
    const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (!z.string().email().safeParse(e.workEmail).success) issue("workEmail", "Enter a valid work email");
    if (e.password.length < 8) issue("password", "Use at least 8 characters");
  });
export type NewEmployeeForm = z.output<typeof newEmployeeSchema>;
