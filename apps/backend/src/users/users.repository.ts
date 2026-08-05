import type { Prisma, UserRole, UserStatus } from "@prisma/client";
import type { DbClient } from "../common/database/prisma.js";
import { withTenant } from "../common/database/prisma.js";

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

export interface ListUsersOptions {
  companyId: bigint;
  page: number;
  pageSize: number;
  sortField: string;
  sortOrder: "asc" | "desc";
  name?: string;
  email?: string;
  role?: string;
}

const SORTABLE = new Set(["name", "email", "role", "status", "created_at"]);

export class UsersRepository {
  constructor(private readonly db: DbClient) {}

  async list(opts: ListUsersOptions) {
    const { companyId, page, pageSize, name, email, role } = opts;
    const skip = (page - 1) * pageSize;

    const sortField = SORTABLE.has(opts.sortField) ? opts.sortField : "name";
    const sortOrder: Prisma.SortOrder = opts.sortOrder === "desc" ? "desc" : "asc";

    const orderBy: Prisma.UserOrderByWithRelationInput | Prisma.UserOrderByWithRelationInput[] =
      sortField === "name"
        ? [{ firstName: sortOrder }, { lastName: sortOrder }]
        : sortField === "created_at"
          ? { createdAt: sortOrder }
          : ({ [sortField]: sortOrder } as Prisma.UserOrderByWithRelationInput);

    const where: Prisma.UserWhereInput = {
      ...(name
        ? {
            OR: [
              { firstName: { contains: name, mode: "insensitive" } },
              { lastName: { contains: name, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(email ? { email: { contains: email, mode: "insensitive" } } : {}),
      ...(role ? { role: { equals: role as any } } : {}),
    };

    return withTenant(this.db, companyId, async (tx) => {
      const [users, total] = await Promise.all([
        tx.user.findMany({
          where,
          orderBy,
          skip,
          take: pageSize,
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            role: true,
            status: true,
            createdAt: true,
          },
        }),
        tx.user.count({ where }),
      ]);

      return { users, total };
    });
  }

  async create(opts: CreateUserOptions) {
    return withTenant(this.db, opts.companyId, async (tx) => {
      return tx.user.create({
        data: {
          companyId: opts.companyId,
          firstName: opts.firstName,
          lastName: opts.lastName,
          email: opts.email,
          passwordHash: opts.passwordHash,
          role: opts.role,
          status: opts.status,
          createdBy: opts.createdBy,
        },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          status: true,
          createdAt: true,
        },
      });
    });
  }
}
