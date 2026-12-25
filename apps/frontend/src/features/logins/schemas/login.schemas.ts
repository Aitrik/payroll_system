import { z } from "zod";

export const loginSchema = z.object({
  userId: z.string(),
  role: z.object({ id: z.string(), name: z.string(), kind: z.enum(["admin", "employee", "custom"]) }),
  email: z.string(),
  status: z.enum(["active", "inactive", "locked"]),
  mustChangePassword: z.boolean(),
  mfaEnabled: z.boolean(),
});
export type Login = z.infer<typeof loginSchema>;

/** Whose login it is. HR changes employees' logins; only admins change portal users. */
export interface LoginTarget {
  type: "employee" | "user";
  id: string;
  name: string;
}
