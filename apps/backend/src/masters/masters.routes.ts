import type { Holiday } from "@prisma/client";
import type { Router } from "express";
import { z } from "zod";
import type { DbClient } from "../common/database/prisma.js";
import { currentCompanyId } from "../common/context/request-context.js";
import { withTenant } from "../common/database/prisma.js";
import { ConflictError } from "../common/errors/app-error.js";
import { toIsoDate } from "../common/format.js";
import { createCrudRouter, type Resource } from "../common/http/crud-router.js";
import { createProtectedRouter } from "../common/http/protected-router.js";
import type { Env } from "../config/env.js";
import { isProfessionalTaxState, NO_PROFESSIONAL_TAX } from "../payroll/deductions/professional-tax.js";
import { MASTERS_READERS } from "./access.js";

const access = { view: MASTERS_READERS, manage: "masters.manage" } as const;
const name = z.string().transform((v) => v.trim().replace(/\s+/g, " ")).pipe(z.string().min(1).max(100));
const countEmployees = { _count: { select: { employees: true } } } as const;
type Counted<T> = T & { _count: { employees: number } };

function refuseInUse({ name, _count: { employees } }: Counted<{ name: string }>) {
  if (employees > 0) throw new ConflictError(`${name} is used by ${employees} employee(s). Choose something else for them first.`);
}

/** Renaming one renames it on its employees too: the database does that. */
const designations: Resource<Counted<{ id: string; name: string }>, { name: string }> = {
  what: "Designation",
  access,
  schema: z.object({ name }),
  serialize: (d) => ({ id: d.id, name: d.name, employeeCount: d._count.employees }),
  list: (tx, companyId) => tx.designation.findMany({ where: { companyId }, include: countEmployees, orderBy: { name: "asc" } }),
  find: (tx, where) => tx.designation.findFirst({ where, include: countEmployees }),
  create: (tx, companyId, input) => tx.designation.create({ data: { ...input, companyId } }),
  update: (tx, where, data) => tx.designation.update({ where, data }),
  remove: async (tx, where) => {
    refuseInUse(await tx.designation.findFirstOrThrow({ where, include: countEmployees }));
    await tx.designation.delete({ where });
  },
};

const locationSchema = z.object({
  name,
  state: z.string().refine((s) => s === "" || s === NO_PROFESSIONAL_TAX || isProfessionalTaxState(s), "Unknown state").nullish().transform((s) => s || null),
});
const workLocations: Resource<Counted<{ id: string; name: string; state: string | null }>, z.output<typeof locationSchema>> = {
  what: "Work location",
  access,
  schema: locationSchema,
  serialize: (l) => ({ id: l.id, name: l.name, state: l.state, employeeCount: l._count.employees }),
  list: (tx, companyId) => tx.workLocation.findMany({ where: { companyId }, include: countEmployees, orderBy: { name: "asc" } }),
  find: (tx, where) => tx.workLocation.findFirst({ where, include: countEmployees }),
  create: (tx, companyId, input) => tx.workLocation.create({ data: { ...input, companyId } }),
  update: (tx, where, data) => tx.workLocation.update({ where, data }),
  remove: async (tx, where) => {
    refuseInUse(await tx.workLocation.findFirstOrThrow({ where, include: countEmployees }));
    await tx.workLocation.delete({ where });
  },
};

const holidaySchema = z.object({ name, date: z.string().date().transform((d) => new Date(d)) });
const holidays: Resource<Holiday, z.output<typeof holidaySchema>> = {
  what: "Holiday",
  duplicate: "There is already a holiday on this date",
  access,
  schema: holidaySchema,
  serialize: (h) => ({ id: h.id, name: h.name, date: toIsoDate(h.date) }),
  list: (tx, companyId) => tx.holiday.findMany({ where: { companyId }, orderBy: { date: "asc" } }),
  find: (tx, where) => tx.holiday.findFirst({ where }),
  create: (tx, companyId, input) => tx.holiday.create({ data: { ...input, companyId } }),
  update: (tx, where, data) => tx.holiday.update({ where, data }),
  remove: (tx, where) => tx.holiday.delete({ where }),
};

/** Adds a year's holidays at once. Dates that already have one keep it. */
function createManyHolidaysRouter(db: DbClient, env: Env): Router {
  const router = createProtectedRouter(db, env, [access.manage]);
  const schema = z.object({ holidays: z.array(holidaySchema).min(1).max(100) });
  router.post("/", async (req, res) => {
    const input = schema.parse(req.body);
    const companyId = currentCompanyId();
    const { count } = await withTenant(db, companyId, (tx) =>
      tx.holiday.createMany({ data: input.holidays.map((h) => ({ ...h, companyId })), skipDuplicates: true }));
    res.status(201).json({ data: { added: count } });
  });
  return router;
}

const leaveTypeSchema = z.object({
  name,
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,4}$/, "Use 1 to 4 letters or digits"),
  paid: z.boolean(),
});
const leaveTypes: Resource<{ id: string; name: string; code: string; paid: boolean }, z.output<typeof leaveTypeSchema>> = {
  what: "Leave type",
  duplicate: "There is already a leave type with this name or code",
  access,
  schema: leaveTypeSchema,
  serialize: ({ id, name, code, paid }) => ({ id, name, code, paid }),
  list: (tx, companyId) => tx.leaveType.findMany({ where: { companyId, isActive: true }, orderBy: { name: "asc" } }),
  find: (tx, where) => tx.leaveType.findFirst({ where: { ...where, isActive: true } }),
  create: (tx, companyId, input) => tx.leaveType.create({ data: { ...input, companyId } }),
  update: async (tx, where, data) => {
    // Turning paid into unpaid would quietly change leave people have already taken.
    const { paid, _count } = await tx.leaveType.findFirstOrThrow({ where, select: { paid: true, _count: { select: { attendance: true } } } });
    if (paid !== data.paid && _count.attendance > 0) {
      throw new ConflictError("This leave type is already used in attendance. Add a new one instead of changing whether it's paid.");
    }
    return tx.leaveType.update({ where, data });
  },
  // Attendance that uses it keeps it; it can just no longer be chosen.
  remove: async (tx, where) => {
    const used = await tx.attendance.count({ where: { companyId: where.companyId, leaveTypeId: where.id } });
    return used > 0 ? tx.leaveType.update({ where, data: { isActive: false } }) : tx.leaveType.delete({ where });
  },
};

export const createMastersRouters = (db: DbClient, env: Env): [path: string, router: Router][] => [
  ["/designations", createCrudRouter(db, env, designations)],
  ["/work-locations", createCrudRouter(db, env, workLocations)],
  ["/holidays/many", createManyHolidaysRouter(db, env)],
  ["/holidays", createCrudRouter(db, env, holidays)],
  ["/leave-types", createCrudRouter(db, env, leaveTypes)],
];
