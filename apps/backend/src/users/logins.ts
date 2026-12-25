import { randomInt } from "node:crypto";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { forgetSession } from "../common/auth/session-check.js";
import { can } from "../common/context/request-context.js";
import { hashPassword } from "../common/crypto/password.js";
import type { DbClient } from "../common/database/prisma.js";
import { withBypassRls, withTenant } from "../common/database/prisma.js";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../common/errors/app-error.js";

const LOGIN_SELECT = {
  id: true, email: true, status: true, mustChangePassword: true, mfaEnabled: true,
  role: { select: { id: true, name: true, kind: true } },
} satisfies Prisma.UserSelect;
export type Login = Prisma.UserGetPayload<{ select: typeof LOGIN_SELECT }>;

export interface LoginChange {
  companyId: bigint;
  /** Who makes the change. */
  actorId: bigint;
  userId: bigint;
}

/** Sign-in finds people by email alone, so an email can have only one login in the whole app. */
export async function assertEmailFree(db: DbClient, email: string): Promise<void> {
  const taken = await withBypassRls(db, (tx) => tx.user.findFirst({ where: { email: email.toLowerCase() }, select: { id: true } }));
  if (taken) throw new ConflictError("This email already has a login");
}

/** Easy to read out: no letters or digits that look alike. */
function temporaryPassword(): string {
  const letters = "abcdefghjkmnpqrstuvwxyz23456789";
  const group = () => Array.from({ length: 4 }, () => letters[randomInt(letters.length)]).join("");
  return [group(), group(), group()].join("-");
}

export class LoginsRepository {
  constructor(private readonly db: DbClient) {}

  find(companyId: bigint, userId: bigint): Promise<Login | null> {
    return withTenant(this.db, companyId, (tx) => tx.user.findFirst({ where: { id: userId, companyId }, select: LOGIN_SELECT }));
  }

  /** Sets a temporary password and signs the person out everywhere. The password is only ever returned here. */
  async resetPassword(change: LoginChange): Promise<{ login: Login; temporaryPassword: string }> {
    const password = temporaryPassword();
    const passwordHash = await hashPassword(password);
    const login = await this.change(change, "login.password_reset", (current) => {
      if (current.status === "inactive") throw new ValidationError("Turn this login on before resetting its password");
      return { passwordHash, mustChangePassword: true, failedLoginCount: 0, lockedUntil: null, status: "active" };
    });
    return { login, temporaryPassword: password };
  }

  setActive(change: LoginChange, active: boolean): Promise<Login> {
    return this.change(change, active ? "login.on" : "login.off", () =>
      active ? { status: "active", failedLoginCount: 0, lockedUntil: null } : { status: "inactive" },
    );
  }

  /** Only for admins: the routes check that. It counts from the person's next request. */
  async setRole({ companyId, actorId, userId }: LoginChange, roleId: string): Promise<Login> {
    // This also means a company always keeps an admin.
    if (userId === actorId) throw new ValidationError("You can't change your own role. Ask another admin.");
    const login = await withTenant(this.db, companyId, async (tx) => {
      const current = await tx.user.findFirst({
        where: { id: userId, companyId }, select: { role: { select: { name: true } }, employee: { select: { id: true } } },
      });
      if (!current) throw new NotFoundError("Login not found");
      const role = await tx.role.findFirst({ where: { id: roleId, companyId }, select: { name: true, kind: true } });
      if (!role) throw new NotFoundError("Role not found");
      if (role.kind === "employee" && !current.employee) {
        throw new ValidationError("They have no employee record, so this role would show them nothing. Turn off their login instead.");
      }
      await tx.auditLog.create({
        data: {
          companyId, actorId, action: "login.role", entityType: "user", entityId: userId.toString(),
          before: { role: current.role.name }, after: { role: role.name },
        },
      });
      return tx.user.update({ where: { id: userId }, data: { roleId, updatedBy: actorId }, select: LOGIN_SELECT });
    });
    forgetSession(userId);
    return login;
  }

  private async change(
    { companyId, actorId, userId }: LoginChange,
    action: string,
    data: (current: Login) => Prisma.UserUpdateInput,
  ): Promise<Login> {
    // This also means a company always keeps an admin who can sign in.
    if (userId === actorId) throw new ValidationError("You can't do this to your own login. Change your password under Settings.");
    const login = await withTenant(this.db, companyId, async (tx) => {
      const current = await tx.user.findFirst({ where: { id: userId, companyId }, select: LOGIN_SELECT });
      if (!current) throw new NotFoundError("Login not found");
      // Someone with more access than an ordinary employee: resetting their password would mean taking it over.
      if (current.role.kind !== "employee" && !can("access.manage")) throw new ForbiddenError("Only a company admin can change this login");
      const updated = await tx.user.update({
        where: { id: userId }, data: { ...data(current), sessionsFrom: new Date(), updatedBy: actorId }, select: LOGIN_SELECT,
      });
      await tx.refreshToken.updateMany({ where: { userId, companyId, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.auditLog.create({ data: { companyId, actorId, action, entityType: "user", entityId: userId.toString() } });
      return updated;
    });
    forgetSession(userId);
    return login;
  }
}

export const loginActiveSchema = z.object({ active: z.boolean() });

export const roleChangeSchema = z.object({ roleId: z.string().uuid() });

export const serializeLogin = (login: Login) => ({
  userId: login.id.toString(),
  role: login.role,
  email: login.email, status: login.status, mustChangePassword: login.mustChangePassword, mfaEnabled: login.mfaEnabled,
});
