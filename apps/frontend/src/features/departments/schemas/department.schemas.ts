import { z } from "zod";
import { requiredText } from "@/shared/validators";

export const departmentSchema = z.object({ id: z.string(), name: z.string(), employeeCount: z.number() });
export type Department = z.infer<typeof departmentSchema>;

export const departmentFormSchema = z.object({ name: requiredText("Enter a name").pipe(z.string().max(100, "Use up to 100 characters")) });
