import type { Prisma, UserRole, UserStatus } from "@prisma/client";
import type { DbClient } from "../common/database/prisma.js";
import { withTenant } from "../common/database/prisma.js";
import { assertEmailFree } from "./logins.js";
import type { PageQuery } from "../common/http/request.js";

export interface CreateUserOptions {
  companyId: bigint;
  firstName: string;
  lastName: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  status: UserStatus;
  createdBy: bigint;
}

export interface ListUsersOptions extends PageQuery {
  companyId: bigint;
  name?: string;
  email?: string;
  role?: UserRole;
}

const SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  status: true,
  createdAt: true,
} satisfies Prisma.UserSelect;
export type PortalUser = Prisma.UserGetPayload<{ select: typeof SELECT }>;

const SORTABLE = new Set(["name", "email", "role", "status", "created_at"]);

export class UsersRepository {
  constructor(private readonly db: DbClient) {}

  async list(opts: ListUsersOptions) {
    const { companyId, page, pageSize, sortOrder, name, email, role } = opts;
    const skip = (page - 1) * pageSize;

    const sortField = SORTABLE.has(opts.sortField) ? opts.sortField : "name";

    const orderBy: Prisma.UserOrderByWithRelationInput[] =
      sortField === "name"
        ? [{ firstName: sortOrder }, { lastName: sortOrder }]
        : sortField === "created_at"
          ? [{ createdAt: sortOrder }]
          : [{ [sortField]: sortOrder }];
    // Settles ties, so nobody is repeated or skipped between pages.
    orderBy.push({ id: "asc" });

    const where: Prisma.UserWhereInput = {
      companyId,
      ...(name
        ? {
            OR: [
              { firstName: { contains: name, mode: "insensitive" } },
              { lastName: { contains: name, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(email ? { email: { contains: email, mode: "insensitive" } } : {}),
      ...(role ? { role } : {}),
    };

    return withTenant(this.db, companyId, async (tx) => {
      const [users, total] = await Promise.all([
        tx.user.findMany({
          where,
          orderBy,
          skip,
          take: pageSize,
          select: SELECT,
        }),
        tx.user.count({ where }),
      ]);

      return { users, total };
    });
  }

  async create(opts: CreateUserOptions) {
    await assertEmailFree(this.db, opts.email);
    return withTenant(this.db, opts.companyId, async (tx) => {
      return tx.user.create({
        data: {
          companyId: opts.companyId,
          firstName: opts.firstName,
          lastName: opts.lastName,
          email: opts.email.toLowerCase(),
          passwordHash: opts.passwordHash,
          mustChangePassword: true,
          role: opts.role,
          status: opts.status,
          createdBy: opts.createdBy,
        },
        select: SELECT,
      });
    });
  }
}
