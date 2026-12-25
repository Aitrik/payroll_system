import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { toIsoDate, toRupees } from "../common/format.js";
import type { Resource } from "../common/http/crud-router.js";
import { BUSINESS_ACCESS, LINKS, optionalCost, optionalDate, optionalId, optionalText, resolveLinks, serializeLinks } from "./fields.js";

const schema = z.object({
  name: z
    .string()
    .trim()
    .toLowerCase()
    .max(253)
    .regex(/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z0-9-]{2,}$/, "Enter a domain such as example.com"),
  projectId: optionalId,
  clientId: optionalId,
  registrar: optionalText(),
  expiresOn: optionalDate,
  autoRenew: z.boolean().default(false),
  yearlyCostRupees: optionalCost,
  notes: optionalText(5000),
});

const include = LINKS satisfies Prisma.DomainInclude;
type Row = Prisma.DomainGetPayload<{ include: typeof include }>;
type Input = z.output<typeof schema>;

const toColumns = ({ yearlyCostRupees, ...data }: Input) => ({ ...data, yearlyCostPaise: yearlyCostRupees });

export const domains: Resource<Row, Input> = {
  what: "Domain",
  access: BUSINESS_ACCESS,
  schema,
  serialize: (d) => ({
    id: d.id,
    name: d.name,
    ...serializeLinks(d),
    registrar: d.registrar,
    expiresOn: d.expiresOn && toIsoDate(d.expiresOn),
    autoRenew: d.autoRenew,
    yearlyCostRupees: d.yearlyCostPaise === null ? null : toRupees(d.yearlyCostPaise),
    notes: d.notes,
  }),
  list: (tx, companyId) => tx.domain.findMany({ where: { companyId }, include, orderBy: { name: "asc" } }),
  find: (tx, where) => tx.domain.findFirst({ where, include }),
  check: resolveLinks,
  create: (tx, companyId, input) => tx.domain.create({ data: { ...toColumns(input), companyId } }),
  update: (tx, where, input) => tx.domain.update({ where, data: toColumns(input) }),
  remove: (tx, where) => tx.domain.delete({ where }),
};
