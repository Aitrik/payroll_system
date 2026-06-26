import type { Request, Response } from "express";
import { z } from "zod";
import type { UserRole, UserStatus } from "@prisma/client";
import type { UsersRepository } from "./users.repository.js";
import { getRequestContext } from "../common/context/request-context.js";
import { UnauthorizedError } from "../common/errors/app-error.js";
import { hashPassword } from "../common/crypto/password.js";

const createUserSchema = z.object({
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(8),
  role: z.enum(["company_admin", "hr", "employee"]).default("hr"),
  status: z.enum(["active", "inactive"]).default("active"),
});

export class UsersController {
  constructor(private readonly repo: UsersRepository) {}

  list = async (req: Request, res: Response): Promise<void> => {
    const ctx = getRequestContext();
    if (!ctx?.companyId) throw new UnauthorizedError("Not authenticated");

    const page = Math.max(1, parseInt(String(req.query.page ?? "1"), 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(String(req.query.pageSize ?? "20"), 10) || 20));
    const sortField = String(req.query.sortField ?? "name");
    const sortOrder = req.query.sortOrder === "desc" ? ("desc" as const) : ("asc" as const);
    const name = req.query.name ? String(req.query.name) : undefined;
    const email = req.query.email ? String(req.query.email) : undefined;
    const role = req.query.role ? String(req.query.role) : undefined;

    const { users, total } = await this.repo.list({
      companyId: ctx.companyId,
      page,
      pageSize,
      sortField,
      sortOrder,
      name,
      email,
      role,
    });

    const data = users.map((u) => ({
      id: u.id.toString(),
      name: `${u.firstName} ${u.lastName}`,
      email: u.email,
      role: u.role,
      status: u.status,
      created_at: u.createdAt.toISOString(),
    }));

    res.json({ data, total });
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const ctx = getRequestContext();
    if (!ctx?.companyId || !ctx.userId) throw new UnauthorizedError("Not authenticated");

    const body = createUserSchema.parse(req.body);
    const passwordHash = await hashPassword(body.password);

    const user = await this.repo.create({
      companyId: ctx.companyId,
      firstName: body.firstName,
      lastName: body.lastName,
      email: body.email,
      passwordHash,
      role: body.role as UserRole,
      status: body.status as UserStatus,
      createdBy: ctx.userId,
    });

    res.status(201).json({
      id: user.id.toString(),
      name: `${user.firstName} ${user.lastName}`,
      email: user.email,
      role: user.role,
      status: user.status,
      created_at: user.createdAt.toISOString(),
    });
  };
}
