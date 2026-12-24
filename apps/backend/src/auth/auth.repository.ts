import { randomUUID } from "node:crypto";
import type { Prisma, User } from "@prisma/client";
import type { DbClient } from "../common/database/prisma.js";
import { withTenant, withBypassRls } from "../common/database/prisma.js";
import { addStarterSalaries } from "../salary-structure/starter-salaries.js";

const WITH_COMPANY = { company: { select: { name: true, logo: true, address: true } } } satisfies Prisma.UserInclude;

export class AuthRepository {
  constructor(private readonly db: DbClient) {}

  findUserByEmailGlobal(email: string) {
    return withBypassRls(this.db, (tx) =>
      tx.user.findFirst({ where: { email: email.toLowerCase() }, include: WITH_COMPANY }),
    );
  }

  findUserById(companyId: bigint, userId: bigint) {
    return withTenant(this.db, companyId, (tx) =>
      tx.user.findFirst({ where: { id: userId, companyId }, include: WITH_COMPANY }),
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

      const user = await tx.user.create({
        data: {
          companyId: company.id,
          email: data.adminEmail.toLowerCase(),
          passwordHash: data.passwordHash,
          firstName: data.firstName,
          lastName: data.lastName,
          role: "company_admin",
        },
      });
      await addStarterSalaries(tx, company.id);

      return { company, user };
    });
  }

  updateUser(companyId: bigint, userId: bigint, data: Prisma.UserUpdateInput) {
    return withTenant(this.db, companyId, (tx) =>
      tx.user.update({ where: { id: userId }, data }),
    );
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

export type AuthUser = User;
