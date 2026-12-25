import type { Prisma } from "@prisma/client";
import { z } from "zod";
import type { Resource } from "../common/http/crud-router.js";
import { BUSINESS_ACCESS, optionalText, requiredName } from "./fields.js";

const schema = z.object({
  name: requiredName,
  status: z.enum(["lead", "active", "inactive"]).default("active"),
  contactName: optionalText(),
  email: z.union([z.literal(""), z.string().trim().email()]).nullish().transform((v) => v || null),
  phone: optionalText(30),
  gstin: optionalText(15),
  notes: optionalText(5000),
});

// Domains and VMs belong to a client directly or through a project.
const COUNTS = { select: { domains: true, virtualMachines: true } } as const;
const include = {
  _count: { select: { projects: true, ...COUNTS.select } },
  projects: { select: { _count: COUNTS } },
} satisfies Prisma.ClientInclude;
type Row = Prisma.ClientGetPayload<{ include: typeof include }>;

export const clients: Resource<Row, z.output<typeof schema>> = {
  what: "Client",
  access: BUSINESS_ACCESS,
  schema,
  serialize: (c) => {
    const total = (field: "domains" | "virtualMachines") => c.projects.reduce((sum, p) => sum + p._count[field], c._count[field]);
    return {
      id: c.id,
      name: c.name,
      status: c.status,
      contactName: c.contactName,
      email: c.email,
      phone: c.phone,
      gstin: c.gstin,
      notes: c.notes,
      projectCount: c._count.projects,
      domainCount: total("domains"),
      vmCount: total("virtualMachines"),
    };
  },
  list: (tx, companyId) => tx.client.findMany({ where: { companyId }, include, orderBy: { name: "asc" } }),
  find: (tx, where) => tx.client.findFirst({ where, include }),
  create: (tx, companyId, data) => tx.client.create({ data: { ...data, companyId } }),
  update: (tx, where, data) => tx.client.update({ where, data }),
  remove: (tx, where) => tx.client.delete({ where }),
};
