import type { Request, Response } from "express";
import { z } from "zod";
import { currentCompanyId, currentUser } from "../common/context/request-context.js";
import { pageQuery, textQuery } from "../common/http/request.js";
import type { PortalUser, UsersRepository } from "./users.repository.js";
import { hashPassword } from "../common/crypto/password.js";

const roleSchema = z.enum(["company_admin", "hr", "employee"]);

const createUserSchema = z.object({
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(8),
  role: roleSchema.default("hr"),
  status: z.enum(["active", "inactive"]).default("active"),
});

function serializeUser(user: PortalUser) {
  return {
    id: user.id.toString(),
    name: `${user.firstName} ${user.lastName}`,
    email: user.email,
    role: user.role,
    status: user.status,
    created_at: user.createdAt.toISOString(),
  };
}

export class UsersController {
  constructor(private readonly repo: UsersRepository) {}

  list = async (req: Request, res: Response): Promise<void> => {
    const companyId = currentCompanyId();
    const { users, total } = await this.repo.list({
      companyId,
      ...pageQuery(req, "name"),
      name: textQuery(req, "name"),
      email: textQuery(req, "email"),
      role: roleSchema.optional().catch(undefined).parse(req.query.role),
    });
    res.json({ data: users.map(serializeUser), total });
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const { companyId, userId } = currentUser();
    const body = createUserSchema.parse(req.body);
    const passwordHash = await hashPassword(body.password);

    const user = await this.repo.create({
      companyId,
      firstName: body.firstName,
      lastName: body.lastName,
      email: body.email,
      passwordHash,
      role: body.role,
      status: body.status,
      createdBy: userId,
    });

    res.status(201).json(serializeUser(user));
  };
}
