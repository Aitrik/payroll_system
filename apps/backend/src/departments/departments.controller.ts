import type { Request, Response } from "express";
import { z } from "zod";
import type { DepartmentsRepository } from "./departments.repository.js";
import { currentCompanyId } from "../common/context/request-context.js";
import { idParam } from "../common/http/request.js";

const departmentSchema = z.object({
  name: z.string().transform((v) => v.trim().replace(/\s+/g, " ")).pipe(z.string().min(1).max(100)),
});

const serialize = (d: { id: bigint; name: string; _count: { employees: number } }) => ({
  id: d.id.toString(),
  name: d.name,
  employeeCount: d._count.employees,
});

export class DepartmentsController {
  constructor(private readonly repo: DepartmentsRepository) {}

  list = async (_req: Request, res: Response): Promise<void> => {
    res.json({ data: (await this.repo.list(currentCompanyId())).map(serialize) });
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const { name } = departmentSchema.parse(req.body);
    res.status(201).json({ data: serialize(await this.repo.create(currentCompanyId(), name)) });
  };

  rename = async (req: Request, res: Response): Promise<void> => {
    const { name } = departmentSchema.parse(req.body);
    res.json({ data: serialize(await this.repo.rename(currentCompanyId(), idParam(req, "Department"), name)) });
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    await this.repo.remove(currentCompanyId(), idParam(req, "Department"));
    res.status(204).end();
  };
}
