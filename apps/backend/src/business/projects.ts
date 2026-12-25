import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { NotFoundError } from "../common/errors/app-error.js";
import { toIsoDate } from "../common/format.js";
import type { Resource } from "../common/http/crud-router.js";
import { BUSINESS_ACCESS, LINKS, optionalDate, optionalId, optionalText, requireClient, requiredName } from "./fields.js";

const schema = z
  .object({
    name: requiredName,
    status: z.enum(["planned", "active", "on_hold", "completed"]).default("active"),
    clientId: optionalId,
    /** An employee's public ID. */
    leadId: optionalId,
    startDate: optionalDate,
    dueDate: optionalDate,
    notes: optionalText(5000),
  })
  .refine((p) => !p.startDate || !p.dueDate || p.dueDate >= p.startDate, {
    message: "The due date is before the start date",
    path: ["dueDate"],
  });

const include = {
  client: LINKS.client,
  lead: { select: { publicId: true, firstName: true, lastName: true } },
  _count: { select: { domains: true, virtualMachines: true } },
} satisfies Prisma.ProjectInclude;
type Row = Prisma.ProjectGetPayload<{ include: typeof include }>;
type Input = z.output<typeof schema>;

async function toColumns(tx: Prisma.TransactionClient, companyId: bigint, { leadId, ...data }: Input) {
  if (!leadId) return { ...data, leadId: null };
  const lead = await tx.employee.findFirst({ where: { publicId: leadId, companyId }, select: { id: true } });
  if (!lead) throw new NotFoundError("Employee not found");
  return { ...data, leadId: lead.id };
}

export const projects: Resource<Row, Input> = {
  what: "Project",
  access: BUSINESS_ACCESS,
  schema,
  serialize: (p) => ({
    id: p.id,
    name: p.name,
    status: p.status,
    client: p.client,
    lead: p.lead && { id: p.lead.publicId, name: `${p.lead.firstName} ${p.lead.lastName}`.trim() },
    startDate: p.startDate && toIsoDate(p.startDate),
    dueDate: p.dueDate && toIsoDate(p.dueDate),
    notes: p.notes,
    domainCount: p._count.domains,
    vmCount: p._count.virtualMachines,
  }),
  list: (tx, companyId) => tx.project.findMany({ where: { companyId }, include, orderBy: [{ name: "asc" }, { id: "asc" }] }),
  find: (tx, where) => tx.project.findFirst({ where, include }),
  check: async (tx, companyId, input, id) => {
    await requireClient(tx, companyId, input.clientId);
    if (id && input.clientId) {
      // Its domains and VMs now take their client from the project.
      const where = { companyId, projectId: id };
      await tx.domain.updateMany({ where, data: { clientId: null } });
      await tx.virtualMachine.updateMany({ where, data: { clientId: null } });
    }
    return input;
  },
  create: async (tx, companyId, input) => tx.project.create({ data: { ...(await toColumns(tx, companyId, input)), companyId } }),
  update: async (tx, where, input) => tx.project.update({ where, data: await toColumns(tx, where.companyId, input) }),
  remove: (tx, where) => tx.project.delete({ where }),
};
