import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { toIsoDate, toRupees } from "../common/format.js";
import type { Resource } from "../common/http/crud-router.js";
import { BUSINESS_ACCESS,
  LINKS,
  optionalCost,
  optionalCount,
  optionalDate,
  optionalId,
  optionalText,
  requiredName,
  resolveLinks,
  serializeLinks,
} from "./fields.js";

const schema = z.object({
  name: requiredName,
  status: z.enum(["running", "stopped", "retired"]).default("running"),
  projectId: optionalId,
  clientId: optionalId,
  provider: optionalText(),
  ipAddress: z.union([z.literal(""), z.string().trim().ip()]).nullish().transform((v) => v || null),
  operatingSystem: optionalText(),
  cpuCores: optionalCount,
  ramGb: optionalCount,
  diskGb: optionalCount,
  renewsOn: optionalDate,
  monthlyCostRupees: optionalCost,
  notes: optionalText(5000),
});

const include = LINKS satisfies Prisma.VirtualMachineInclude;
type Row = Prisma.VirtualMachineGetPayload<{ include: typeof include }>;
type Input = z.output<typeof schema>;

const toColumns = ({ monthlyCostRupees, ...data }: Input) => ({ ...data, monthlyCostPaise: monthlyCostRupees });

export const vms: Resource<Row, Input> = {
  what: "VM",
  access: BUSINESS_ACCESS,
  schema,
  serialize: (v) => ({
    id: v.id,
    name: v.name,
    status: v.status,
    ...serializeLinks(v),
    provider: v.provider,
    ipAddress: v.ipAddress,
    operatingSystem: v.operatingSystem,
    cpuCores: v.cpuCores,
    ramGb: v.ramGb,
    diskGb: v.diskGb,
    renewsOn: v.renewsOn && toIsoDate(v.renewsOn),
    monthlyCostRupees: v.monthlyCostPaise === null ? null : toRupees(v.monthlyCostPaise),
    notes: v.notes,
  }),
  list: (tx, companyId) => tx.virtualMachine.findMany({ where: { companyId }, include, orderBy: [{ name: "asc" }, { id: "asc" }] }),
  find: (tx, where) => tx.virtualMachine.findFirst({ where, include }),
  check: resolveLinks,
  create: (tx, companyId, input) => tx.virtualMachine.create({ data: { ...toColumns(input), companyId } }),
  update: (tx, where, input) => tx.virtualMachine.update({ where, data: toColumns(input) }),
  remove: (tx, where) => tx.virtualMachine.delete({ where }),
};
