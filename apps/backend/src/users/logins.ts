import { randomInt } from "node:crypto";
import { z } from "zod";
import type { Prisma, UserRole } from "@prisma/client";
import { forgetSession } from "../common/auth/session-check.js";
import { hashPassword } from "../common/crypto/password.js";
import type { DbClient } from "../common/database/prisma.js";
import { withBypassRls, withTenant } from "../common/database/prisma.js";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../common/errors/app-error.js";

const LOGIN_SELECT = {
  id: true, email: true, role: true, status: true, mustChangePassword: true, mfaEnabled: true,
} satisfies Prisma.UserSelect;
export type Login = Prisma.UserGetPayload<{ select: typeof LOGIN_SELECT }>;

export interface LoginChange {
  companyId: bigint;
  /** Who makes the change. */
  actorId: bigint;
  userId: bigint;
  /** Refuse other roles. HR must not take over an admin's login. */
  onlyRole?: UserRole;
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

  private async change(
    { companyId, actorId, userId, onlyRole }: LoginChange,
    action: string,
    data: (current: Login) => Prisma.UserUpdateInput,
  ): Promise<Login> {
    // This also means a company always keeps an admin who can sign in.
    if (userId === actorId) throw new ValidationError("You can't do this to your own login. Change your password under Settings.");
    const login = await withTenant(this.db, companyId, async (tx) => {
      const current = await tx.user.findFirst({ where: { id: userId, companyId }, select: LOGIN_SELECT });
      if (!current) throw new NotFoundError("Login not found");
      if (onlyRole && current.role !== onlyRole) throw new ForbiddenError("Only an admin can change this login, under Portal users");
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

export const serializeLogin = (login: Login) => ({
  email: login.email, status: login.status, mustChangePassword: login.mustChangePassword, mfaEnabled: login.mfaEnabled,
});
