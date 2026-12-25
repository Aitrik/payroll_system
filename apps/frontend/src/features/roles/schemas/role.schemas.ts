import { PERMISSIONS } from "@payroll/shared";
import { z } from "zod";
import { requiredText } from "@/shared/validators";

export const roleSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** Company admin and Employee are built in. Only custom roles can change. */
  kind: z.enum(["admin", "employee", "custom"]),
  permissions: z.array(z.string()),
  userCount: z.number(),
});
export type Role = z.infer<typeof roleSchema>;

export const roleFormSchema = z.object({
  name: requiredText("Enter a name").pipe(z.string().max(60, "Use up to 60 characters")),
  permissions: z.array(z.enum(PERMISSIONS)).min(1, "Tick at least one"),
});
export type RoleForm = z.output<typeof roleFormSchema>;
