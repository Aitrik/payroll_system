import type { Request, Response } from "express";
import { z } from "zod";
import { getRequestContext } from "../common/context/request-context.js";
import { UnauthorizedError } from "../common/errors/app-error.js";
import type { SalaryStructureRepository } from "./salary-structure.repository.js";

function formatMoney(paise: bigint) {
  return Number(paise) / 100;
}

function serializeComponent(c: any) {
  return {
    id: c.id.toString(),
    companyId: c.companyId.toString(),
    name: c.name,
    code: c.code,
    type: c.type,
    calculationType: c.calculationType,
    defaultValue: Number(c.defaultValue),
    displayOrder: c.displayOrder,
    isActive: c.isActive,
  };
}

function serializeStructure(s: any) {
  return {
    id: s.id.toString(),
    name: s.name,
    isDefault: s.isDefault,
    isActive: s.isActive,
    employeeCount: s._count?.assignments ?? undefined,
    components: (s.components ?? []).map((sc: any) => ({
      id: sc.id.toString(),
      salaryComponentId: sc.salaryComponentId.toString(),
      valueOverride: sc.valueOverride !== null ? Number(sc.valueOverride) : null,
      displayOrder: sc.displayOrder,
      component: serializeComponent(sc.component),
    })),
  };
}

function serializeAssignment(a: any) {
  return {
    id: a.id.toString(),
    employeeId: a.employeeId.toString(),
    employeeCode: a.employee.employeeCode,
    employeeName: `${a.employee.firstName} ${a.employee.lastName}`.trim(),
    department: a.employee.department ?? null,
    salaryStructureId: a.salaryStructureId.toString(),
    structureName: a.structure.name,
    annualCtcRupees: formatMoney(a.annualCtcPaise),
    effectiveFrom: a.effectiveFrom.toISOString().slice(0, 10),
    effectiveTo: a.effectiveTo ? a.effectiveTo.toISOString().slice(0, 10) : null,
  };
}

const createComponentSchema = z.object({
  name: z.string().trim().min(1),
  code: z.string().trim().min(1).max(20),
  type: z.enum(["earning", "deduction"]),
  calculationType: z.enum(["flat", "pct_of_basic", "pct_of_ctc", "pct_of_gross", "residual", "statutory_pf"]),
  defaultValue: z.number().min(0),
  displayOrder: z.number().int().default(0),
});

const createStructureSchema = z.object({
  name: z.string().trim().min(1),
  isDefault: z.boolean().default(false),
  components: z.array(z.object({
    salaryComponentId: z.string(),
    valueOverride: z.number().nullable().default(null),
    displayOrder: z.number().int().default(0),
  })).min(1),
});

const assignSalarySchema = z.object({
  employeeId: z.string(),
  salaryStructureId: z.string(),
  annualCtcRupees: z.number().positive(),
  effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export class SalaryStructureController {
  constructor(private readonly repo: SalaryStructureRepository) {}

  listComponents = async (_req: Request, res: Response): Promise<void> => {
    const ctx = getRequestContext();
    if (!ctx?.companyId) throw new UnauthorizedError("Not authenticated");
    const components = await this.repo.listComponents(ctx.companyId);
    res.json({ data: components.map(serializeComponent) });
  };

  createComponent = async (req: Request, res: Response): Promise<void> => {
    const ctx = getRequestContext();
    if (!ctx?.companyId) throw new UnauthorizedError("Not authenticated");
    const body = createComponentSchema.parse(req.body);
    const component = await this.repo.createComponent({ companyId: ctx.companyId, ...body });
    res.status(201).json({ data: serializeComponent(component) });
  };

  updateComponent = async (req: Request, res: Response): Promise<void> => {
    const ctx = getRequestContext();
    if (!ctx?.companyId) throw new UnauthorizedError("Not authenticated");
    const id = BigInt(String(req.params.id));
    const body = createComponentSchema.partial().parse(req.body);
    const component = await this.repo.updateComponent(ctx.companyId, id, body);
    res.json({ data: serializeComponent(component) });
  };

  listStructures = async (_req: Request, res: Response): Promise<void> => {
    const ctx = getRequestContext();
    if (!ctx?.companyId) throw new UnauthorizedError("Not authenticated");
    const structures = await this.repo.listStructures(ctx.companyId);
    res.json({ data: structures.map(serializeStructure) });
  };

  getStructure = async (req: Request, res: Response): Promise<void> => {
    const ctx = getRequestContext();
    if (!ctx?.companyId) throw new UnauthorizedError("Not authenticated");
    const id = BigInt(String(req.params.id));
    const structure = await this.repo.getStructure(ctx.companyId, id);
    if (!structure) throw new UnauthorizedError("Structure not found");
    res.json({ data: serializeStructure(structure) });
  };

  createStructure = async (req: Request, res: Response): Promise<void> => {
    const ctx = getRequestContext();
    if (!ctx?.companyId) throw new UnauthorizedError("Not authenticated");
    const body = createStructureSchema.parse(req.body);
    const structure = await this.repo.createStructure({
      companyId: ctx.companyId,
      name: body.name,
      isDefault: body.isDefault,
      components: body.components.map((c) => ({
        salaryComponentId: BigInt(c.salaryComponentId),
        valueOverride: c.valueOverride,
        displayOrder: c.displayOrder,
      })),
    });
    res.status(201).json({ data: serializeStructure(structure) });
  };

  updateStructure = async (req: Request, res: Response): Promise<void> => {
    const ctx = getRequestContext();
    if (!ctx?.companyId) throw new UnauthorizedError("Not authenticated");
    const id = BigInt(String(req.params.id));
    const body = createStructureSchema.partial().parse(req.body);
    const structure = await this.repo.updateStructure(ctx.companyId, id, {
      name: body.name,
      isDefault: body.isDefault,
      components: body.components?.map((c) => ({
        salaryComponentId: BigInt(c.salaryComponentId),
        valueOverride: c.valueOverride ?? null,
        displayOrder: c.displayOrder ?? 0,
      })),
    });
    res.json({ data: serializeStructure(structure) });
  };

  listAssignments = async (_req: Request, res: Response): Promise<void> => {
    const ctx = getRequestContext();
    if (!ctx?.companyId) throw new UnauthorizedError("Not authenticated");
    const assignments = await this.repo.listAssignments(ctx.companyId);
    res.json({ data: assignments.map(serializeAssignment) });
  };

  assignSalary = async (req: Request, res: Response): Promise<void> => {
    const ctx = getRequestContext();
    if (!ctx?.companyId) throw new UnauthorizedError("Not authenticated");
    const body = assignSalarySchema.parse(req.body);
    const assignment = await this.repo.assignSalary({
      companyId: ctx.companyId,
      employeeId: BigInt(body.employeeId),
      salaryStructureId: BigInt(body.salaryStructureId),
      annualCtcPaise: BigInt(Math.round(body.annualCtcRupees * 100)),
      effectiveFrom: new Date(body.effectiveFrom),
    });
    res.status(201).json({ data: serializeAssignment(assignment) });
  };
}
