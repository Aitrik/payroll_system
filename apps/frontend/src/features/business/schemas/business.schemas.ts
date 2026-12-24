import { z } from "zod";
import { optionalNumber, requiredText } from "@/shared/validators";

// What the backend sends.
const link = z.object({ id: z.string(), name: z.string() }).nullable();
const text = z.string().nullable();
const number = z.number().nullable();

export const clientSchema = z.object({
  id: z.string(),
  name: z.string(),
  status: z.enum(["lead", "active", "inactive"]),
  contactName: text,
  email: text,
  phone: text,
  gstin: text,
  notes: text,
  projectCount: z.number(),
  domainCount: z.number(),
  vmCount: z.number(),
});
export type Client = z.infer<typeof clientSchema>;

export const projectSchema = z.object({
  id: z.string(),
  name: z.string(),
  status: z.enum(["planned", "active", "on_hold", "completed"]),
  client: link,
  lead: link,
  startDate: text,
  dueDate: text,
  notes: text,
  domainCount: z.number(),
  vmCount: z.number(),
});
export type Project = z.infer<typeof projectSchema>;

export const domainSchema = z.object({
  id: z.string(),
  name: z.string(),
  project: link,
  client: link,
  registrar: text,
  expiresOn: text,
  autoRenew: z.boolean(),
  yearlyCostRupees: number,
  notes: text,
});
export type Domain = z.infer<typeof domainSchema>;

export const vmSchema = z.object({
  id: z.string(),
  name: z.string(),
  status: z.enum(["running", "stopped", "retired"]),
  project: link,
  client: link,
  provider: text,
  ipAddress: text,
  operatingSystem: text,
  cpuCores: number,
  ramGb: number,
  diskGb: number,
  renewsOn: text,
  monthlyCostRupees: number,
  notes: text,
});
export type Vm = z.infer<typeof vmSchema>;

// What the forms check and send. Empty dates and links are sent as null.
const optionalText = z.string().trim();
const orNull = z.string().transform((v) => v || null);
const optionalCount = z
  .string()
  .trim()
  .regex(/^([1-9]\d{0,5})?$/, "Enter a whole number")
  .transform((v) => (v === "" ? null : Number(v)));
const name = requiredText("Enter a name");

export const clientFormSchema = z.object({
  name,
  status: clientSchema.shape.status,
  contactName: optionalText,
  email: z.union([z.literal(""), z.string().trim().email("Enter a valid email")]),
  phone: optionalText.pipe(z.string().max(30, "Use up to 30 characters")),
  gstin: optionalText.pipe(z.string().toUpperCase().regex(/^(\d{2}[A-Z0-9]{13})?$/, "A GSTIN has 15 characters, such as 27ABCDE1234F1Z5")),
  notes: optionalText,
});

export const projectFormSchema = z
  .object({
    name,
    status: projectSchema.shape.status,
    clientId: orNull,
    leadId: orNull,
    startDate: orNull,
    dueDate: orNull,
    notes: optionalText,
  })
  .refine((p) => !p.startDate || !p.dueDate || p.dueDate >= p.startDate, {
    message: "This is before the start date",
    path: ["dueDate"],
  });

export const domainFormSchema = z.object({
  name: z
    .string()
    .trim()
    .toLowerCase()
    // People paste the address from their browser.
    .transform((v) => v.replace(/^https?:\/\//, "").replace(/\/.*$/, ""))
    .pipe(z.string().regex(/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z0-9-]{2,}$/, "Enter a domain such as example.com")),
  projectId: orNull,
  clientId: orNull,
  registrar: optionalText,
  expiresOn: orNull,
  autoRenew: z.boolean(),
  yearlyCostRupees: optionalNumber,
  notes: optionalText,
});

export const vmFormSchema = z.object({
  name,
  status: vmSchema.shape.status,
  projectId: orNull,
  clientId: orNull,
  provider: optionalText,
  ipAddress: z.union([z.literal(""), z.string().trim().ip("Enter an IP address such as 10.0.0.5")]),
  operatingSystem: optionalText,
  cpuCores: optionalCount,
  ramGb: optionalCount,
  diskGb: optionalCount,
  renewsOn: orNull,
  monthlyCostRupees: optionalNumber,
  notes: optionalText,
});
