import { z } from "zod";
import { requiredText } from "@/shared/validators";

export const portalUserSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.enum(["company_admin", "hr", "employee"]),
  status: z.enum(["active", "inactive", "locked"]),
  created_at: z.string(),
});
export type PortalUser = z.infer<typeof portalUserSchema>;

export const newUserSchema = z.object({
  firstName: requiredText("Enter the first name"),
  lastName: requiredText("Enter the last name"),
  email: z.string().trim().email("Enter a valid email"),
  password: z.string().min(8, "Use at least 8 characters"),
  role: portalUserSchema.shape.role,
});
export type NewUserForm = z.output<typeof newUserSchema>;
