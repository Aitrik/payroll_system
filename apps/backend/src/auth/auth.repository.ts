import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import type { DbClient } from "../common/database/prisma.js";
import { withTenant, withBypassRls } from "../common/database/prisma.js";
import { addStarterLeaveTypes } from "../masters/starter-leave-types.js";
import { addStarterRoles } from "../roles/starter-roles.js";
import { addStarterSalaries } from "../salary-structure/starter-salaries.js";

const FOR_SESSION = {
  company: { select: { name: true, logo: true, address: true, attendanceFrom: true } },
  role: { select: { name: true, kind: true, permissions: true } },
  employee: { select: { id: true } },
} satisfies Prisma.UserInclude;
export type SessionAccount = Prisma.UserGetPayload<{ include: typeof FOR_SESSION }>;

export class AuthRepository {
  constructor(private readonly db: DbClient) {}

  findUserByEmailGlobal(email: string) {
    return withBypassRls(this.db, (tx) =>
      tx.user.findFirst({ where: { email: email.toLowerCase() }, include: FOR_SESSION }),
    );
  }

  findUserById(companyId: bigint, userId: bigint) {
    return withTenant(this.db, companyId, (tx) =>
      tx.user.findFirst({ where: { id: userId, companyId }, include: FOR_SESSION }),
    );
  }

  createCompanyWithAdmin(data: {
    companyName: string;
    companyLogo: string | null;
    timezone: string;
    adminEmail: string;
    passwordHash: string;
    firstName: string;
    lastName: string;
  }) {
    return withBypassRls(this.db, async (tx) => {
      const company = await tx.company.create({
        data: {
          name: data.companyName,
          logo: data.companyLogo,
          timezone: data.timezone,
        },
      });

      const { adminRoleId } = await addStarterRoles(tx, company.id);
      const user = await tx.user.create({
        data: {
          companyId: company.id,
          roleId: adminRoleId,
          email: data.adminEmail.toLowerCase(),
          passwordHash: data.passwordHash,
          firstName: data.firstName,
          lastName: data.lastName,
        },
        include: FOR_SESSION,
      });
      await addStarterSalaries(tx, company.id);
      await addStarterLeaveTypes(tx, company.id);

      return { company, user };
    });
  }

  updateUser(companyId: bigint, userId: bigint, data: Prisma.UserUpdateInput) {
    return withTenant(this.db, companyId, (tx) =>
      tx.user.update({ where: { id: userId }, data }),
    );
  }

  /**
   * Counts a try before its password is checked, so many at once can't slip past the lock.
   * The last one allowed locks the account already; the right password and code take that back.
   */
  takeLoginAttempt(companyId: bigint, userId: bigint, { allowed, lockMs }: { allowed: number; lockMs: number }): Promise<boolean> {
    return withTenant(this.db, companyId, async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${userId} FOR NO KEY UPDATE`;
      const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { failedLoginCount: true, lockedUntil: true, status: true } });
      if (user.lockedUntil && user.lockedUntil > new Date()) return false;

      const failedLoginCount = user.lockedUntil ? 1 : user.failedLoginCount + 1;
      const locks = failedLoginCount >= allowed;
      await tx.user.update({
        where: { id: userId },
        data: {
          failedLoginCount,
          lockedUntil: locks ? new Date(Date.now() + lockMs) : null,
          // Keep "inactive": a lock expires, a deactivation must not.
          ...(user.status !== "inactive" && { status: locks ? ("locked" as const) : ("active" as const) }),
        },
      });
      return true;
    });
  }

  /** The password was right and only the two-step code is still missing. Earlier wrong tries stay counted. */
  returnLoginAttempt(companyId: bigint, userId: bigint) {
    return this.updateUser(companyId, userId, { failedLoginCount: { decrement: 1 }, lockedUntil: null, status: "active" });
  }

  createRefreshToken(data: {
    companyId: bigint;
    userId: bigint;
    tokenHash: string;
    expiresAt: Date;
  }) {
    return withTenant(this.db, data.companyId, (tx) =>
      tx.refreshToken.create({ data }),
    );
  }

  findRefreshTokenByHash(tokenHash: string) {
    return withBypassRls(this.db, (tx) =>
      tx.refreshToken.findFirst({
        where: { tokenHash, revokedAt: null },
        include: { user: true },
      }),
    );
  }

  revokeRefreshToken(id: bigint, companyId: bigint) {
    return withTenant(this.db, companyId, (tx) =>
      tx.refreshToken.update({
        where: { id },
        data: { revokedAt: new Date() },
      }),
    );
  }

  revokeAllUserRefreshTokens(companyId: bigint, userId: bigint) {
    return withTenant(this.db, companyId, (tx) =>
      tx.refreshToken.updateMany({
        where: { userId, companyId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    );
  }

  static newRefreshJti(): string {
    return randomUUID();
  }
}

