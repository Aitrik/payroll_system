import { Prisma } from "@prisma/client";
import { completePermissions, PERMISSIONS } from "@payroll/shared";
import type { Router } from "express";
import { z } from "zod";
import { forgetSession } from "../common/auth/session-check.js";
import { currentCompanyId, currentUser } from "../common/context/request-context.js";
import type { DbClient } from "../common/database/prisma.js";
import { withTenant } from "../common/database/prisma.js";
import { ConflictError, NotFoundError, ValidationError } from "../common/errors/app-error.js";
import { createProtectedRouter } from "../common/http/protected-router.js";
import { publicIdParam } from "../common/http/request.js";
import type { Env } from "../config/env.js";

const roleSchema = z.object({
  name: z.string().transform((v) => v.trim().replace(/\s+/g, " ")).pipe(z.string().min(1).max(60)),
  permissions: z.array(z.enum(PERMISSIONS)).min(1, "Choose at least one thing this role can do").transform(completePermissions),
});

const SELECT = { id: true, name: true, kind: true, permissions: true, _count: { select: { users: true } } } satisfies Prisma.RoleSelect;
type Row = Prisma.RoleGetPayload<{ select: typeof SELECT }>;
const serialize = ({ _count, ...role }: Row) => ({ ...role, userCount: _count.users });

/** Only company admins, because a role decides what everyone else can do. */
export function createRolesRouter(db: DbClient, env: Env): Router {
  const router = createProtectedRouter(db, env, ["access.manage"]);

  /** Finds a role that can be changed: one of this company's own, not a fixed one. */
  const requireCustom = async (tx: Prisma.TransactionClient, id: string) => {
    const role = await tx.role.findFirst({ where: { id, companyId: currentCompanyId() }, select: SELECT });
    if (!role) throw new NotFoundError("Role not found");
    if (role.kind !== "custom") throw new ValidationError(`${role.name} is built in, so it can't be changed or deleted`);
    return role;
  };
  const save = async <T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> => {
    try {
      return await withTenant(db, currentCompanyId(), work);
    } catch (error) {
      const code = error instanceof Prisma.PrismaClientKnownRequestError ? error.code : null;
      if (code === "P2002") throw new ConflictError("There is already a role with this name");
      throw error;
    }
  };
  const audit = (tx: Prisma.TransactionClient, action: string, id: string, before: Prisma.InputJsonValue | undefined, after?: Prisma.InputJsonValue) => {
    const { companyId, userId } = currentUser();
    return tx.auditLog.create({ data: { companyId, actorId: userId, action, entityType: "role", entityId: id, before, after } });
  };

  router.get("/", async (_req, res) => {
    const companyId = currentCompanyId();
    const roles = await withTenant(db, companyId, (tx) => tx.role.findMany({ where: { companyId }, select: SELECT, orderBy: { name: "asc" } }));
    // Company admin first and Employee last.
    const order = { admin: 0, custom: 1, employee: 2 };
    res.json({ data: roles.sort((a, b) => order[a.kind] - order[b.kind]).map(serialize) });
  });

  router.post("/", async (req, res) => {
    const input = roleSchema.parse(req.body);
    const role = await save(async (tx) => {
      const created = await tx.role.create({ data: { ...input, companyId: currentCompanyId() }, select: SELECT });
      await audit(tx, "role.created", created.id, undefined, input);
      return created;
    });
    res.status(201).json({ data: serialize(role) });
  });

  router.put("/:id", async (req, res) => {
    const id = publicIdParam(req, "Role");
    const input = roleSchema.parse(req.body);
    const { role, users } = await save(async (tx) => {
      const { name, permissions } = await requireCustom(tx, id);
      const updated = await tx.role.update({ where: { id }, data: input, select: SELECT });
      await audit(tx, "role.changed", id, { name, permissions }, input);
      return { role: updated, users: await tx.user.findMany({ where: { companyId: currentCompanyId(), roleId: id }, select: { id: true } }) };
    });
    // Counts from everyone's next request.
    for (const user of users) forgetSession(user.id);
    res.json({ data: serialize(role) });
  });

  router.delete("/:id", async (req, res) => {
    const id = publicIdParam(req, "Role");
    await save(async (tx) => {
      const { name, permissions, _count } = await requireCustom(tx, id);
      if (_count.users > 0) throw new ConflictError(`${_count.users} ${_count.users === 1 ? "person has" : "people have"} this role. Give them another one first.`);
      await tx.role.delete({ where: { id } });
      await audit(tx, "role.deleted", id, { name, permissions });
    });
    res.status(204).end();
  });

  return router;
}
