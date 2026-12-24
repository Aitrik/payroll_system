import type { Request, Response } from "express";
import { z } from "zod";
import type { SalaryComponent } from "@prisma/client";
import { currentCompanyId } from "../common/context/request-context.js";
import { NotFoundError } from "../common/errors/app-error.js";
import { toIsoDate, toPaise, toRupees } from "../common/format.js";
import { idParam, idSchema } from "../common/http/request.js";
import type { AssignmentWithDetails, SalaryStructureRepository, StructureWithComponents } from "./salary-structure.repository.js";

function serializeComponent(c: SalaryComponent & { _count?: { structureItems: number } }) {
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
    structureCount: c._count?.structureItems,
  };
}

function serializeStructure(s: StructureWithComponents) {
  return {
    id: s.id.toString(),
    name: s.name,
    isDefault: s.isDefault,
    isActive: s.isActive,
    employeeCount: s._count?.assignments,
    components: s.components.map((sc) => ({
      id: sc.id.toString(),
      salaryComponentId: sc.salaryComponentId.toString(),
      valueOverride: sc.valueOverride !== null ? Number(sc.valueOverride) : null,
      displayOrder: sc.displayOrder,
      component: serializeComponent(sc.component),
    })),
  };
}

function serializeAssignment(a: AssignmentWithDetails) {
  return {
    id: a.id.toString(),
    employeeId: a.employee.publicId,
    employeeCode: a.employee.employeeCode,
    employeeName: `${a.employee.firstName} ${a.employee.lastName}`.trim(),
    department: a.employee.department,
    // Null for Basic only salaries.
    salaryStructureId: a.salaryStructureId?.toString() ?? null,
    structureName: a.structure?.name ?? "Basic only",
    monthlyBasicRupees: a.monthlyBasicPaise !== null ? toRupees(a.monthlyBasicPaise) : null,
    pfApplicable: a.pfApplicable,
    hasPf: a.pfApplicable || !!a.structure?.components.length,
    annualCtcRupees: toRupees(a.annualCtcPaise),
    effectiveFrom: toIsoDate(a.effectiveFrom),
    effectiveTo: a.effectiveTo && toIsoDate(a.effectiveTo),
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
    salaryComponentId: idSchema,
    valueOverride: z.number().nullable().default(null),
    displayOrder: z.number().int().default(0),
  })).min(1),
});

const assignSalarySchema = z.object({
  employeeId: z.string().uuid(),
  effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
}).and(z.union([
  z.object({ salaryStructureId: idSchema, annualCtcRupees: z.number().positive() }),
  z.object({ monthlyBasicRupees: z.number().positive(), pfApplicable: z.boolean() }),
]));

export class SalaryStructureController {
  constructor(private readonly repo: SalaryStructureRepository) {}

  listComponents = async (_req: Request, res: Response): Promise<void> => {
    const companyId = currentCompanyId();
    const components = await this.repo.listComponents(companyId);
    res.json({ data: components.map(serializeComponent) });
  };

  createComponent = async (req: Request, res: Response): Promise<void> => {
    const companyId = currentCompanyId();
    const body = createComponentSchema.parse(req.body);
    const component = await this.repo.createComponent({ companyId, ...body });
    res.status(201).json({ data: serializeComponent(component) });
  };

  updateComponent = async (req: Request, res: Response): Promise<void> => {
    const companyId = currentCompanyId();
    const id = idParam(req, "Salary component");
    const body = createComponentSchema.partial().parse(req.body);
    const component = await this.repo.updateComponent(companyId, id, body);
    res.json({ data: serializeComponent(component) });
  };

  deleteComponent = async (req: Request, res: Response): Promise<void> => {
    await this.repo.deleteComponent(currentCompanyId(), idParam(req, "Salary component"));
    res.status(204).end();
  };

  listStructures = async (_req: Request, res: Response): Promise<void> => {
    const companyId = currentCompanyId();
    const structures = await this.repo.listStructures(companyId);
    res.json({ data: structures.map(serializeStructure) });
  };

  getStructure = async (req: Request, res: Response): Promise<void> => {
    const companyId = currentCompanyId();
    const id = idParam(req, "Salary structure");
    const structure = await this.repo.getStructure(companyId, id);
    if (!structure) throw new NotFoundError("Salary structure not found");
    res.json({ data: serializeStructure(structure) });
  };

  createStructure = async (req: Request, res: Response): Promise<void> => {
    const companyId = currentCompanyId();
    const body = createStructureSchema.parse(req.body);
    const structure = await this.repo.createStructure({ companyId, ...body });
    res.status(201).json({ data: serializeStructure(structure) });
  };

  updateStructure = async (req: Request, res: Response): Promise<void> => {
    const companyId = currentCompanyId();
    const id = idParam(req, "Salary structure");
    const body = createStructureSchema.partial().parse(req.body);
    const structure = await this.repo.updateStructure(companyId, id, body);
    res.json({ data: serializeStructure(structure) });
  };

  deleteStructure = async (req: Request, res: Response): Promise<void> => {
    await this.repo.deleteStructure(currentCompanyId(), idParam(req, "Salary structure"));
    res.status(204).end();
  };

  listAssignments = async (_req: Request, res: Response): Promise<void> => {
    const companyId = currentCompanyId();
    const assignments = await this.repo.listAssignments(companyId);
    res.json({ data: assignments.map(serializeAssignment) });
  };

  assignSalary = async (req: Request, res: Response): Promise<void> => {
    const companyId = currentCompanyId();
    const body = assignSalarySchema.parse(req.body);
    const assignment = await this.repo.assignSalary({
      companyId,
      employeePublicId: body.employeeId,
      effectiveFrom: new Date(body.effectiveFrom),
      salary: "salaryStructureId" in body
        ? { salaryStructureId: body.salaryStructureId, annualCtcPaise: toPaise(body.annualCtcRupees) }
        : { monthlyBasicPaise: toPaise(body.monthlyBasicRupees), pfApplicable: body.pfApplicable },
    });
    res.status(201).json({ data: serializeAssignment(assignment) });
  };
}
