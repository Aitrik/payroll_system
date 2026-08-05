import type { Decimal } from "@prisma/client/runtime/library";
import type { DbClient } from "../common/database/prisma.js";
import { withTenant } from "../common/database/prisma.js";
import { ConflictError, NotFoundError, ValidationError } from "../common/errors/app-error.js";

// ── types ──────────────────────────────────────────────────────────────────

export interface CreateComponentOptions {
  companyId: bigint;
  name: string;
  code: string;
  type: "earning" | "deduction";
  calculationType: "flat" | "pct_of_basic" | "pct_of_ctc" | "pct_of_gross" | "residual" | "statutory_pf";
  defaultValue: number;
  displayOrder: number;
}

export interface CreateStructureOptions {
  companyId: bigint;
  name: string;
  isDefault: boolean;
  components: Array<{
    salaryComponentId: bigint;
    valueOverride: number | null;
    displayOrder: number;
  }>;
}

export interface AssignSalaryOptions {
  companyId: bigint;
  employeeId: bigint;
  salaryStructureId: bigint;
  annualCtcPaise: bigint;
  effectiveFrom: Date;
}

// ── repository ─────────────────────────────────────────────────────────────

export class SalaryStructureRepository {
  constructor(private readonly db: DbClient) {}

  // ── salary components ────────────────────────────────────────────────────

  async listComponents(companyId: bigint) {
    return withTenant(this.db, companyId, async (tx) =>
      tx.salaryComponent.findMany({
        where: { companyId },
        orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
      }),
    );
  }

  async createComponent(opts: CreateComponentOptions) {
    const existing = await withTenant(this.db, opts.companyId, async (tx) =>
      tx.salaryComponent.findUnique({
        where: { companyId_code: { companyId: opts.companyId, code: opts.code.toUpperCase() } },
      }),
    );
    if (existing) throw new ConflictError(`Component with code "${opts.code}" already exists`);

    return withTenant(this.db, opts.companyId, async (tx) =>
      tx.salaryComponent.create({
        data: {
          companyId: opts.companyId,
          name: opts.name,
          code: opts.code.toUpperCase(),
          type: opts.type,
          calculationType: opts.calculationType,
          defaultValue: opts.defaultValue,
          displayOrder: opts.displayOrder,
        },
      }),
    );
  }

  async updateComponent(companyId: bigint, id: bigint, data: Partial<Omit<CreateComponentOptions, "companyId" | "code">>) {
    return withTenant(this.db, companyId, async (tx) => {
      const existing = await tx.salaryComponent.findFirst({ where: { id, companyId } });
      if (!existing) throw new NotFoundError("Salary component not found");
      return tx.salaryComponent.update({ where: { id }, data });
    });
  }

  // ── salary structures ────────────────────────────────────────────────────

  async listStructures(companyId: bigint) {
    return withTenant(this.db, companyId, async (tx) =>
      tx.salaryStructure.findMany({
        where: { companyId },
        orderBy: { name: "asc" },
        include: {
          components: {
            orderBy: { displayOrder: "asc" },
            include: { component: true },
          },
          _count: { select: { assignments: true } },
        },
      }),
    );
  }

  async getStructure(companyId: bigint, id: bigint) {
    return withTenant(this.db, companyId, async (tx) =>
      tx.salaryStructure.findFirst({
        where: { id, companyId },
        include: {
          components: {
            orderBy: { displayOrder: "asc" },
            include: { component: true },
          },
        },
      }),
    );
  }

  async createStructure(opts: CreateStructureOptions) {
    if (opts.components.length === 0) throw new ValidationError("Structure must have at least one component");

    return withTenant(this.db, opts.companyId, async (tx) => {
      if (opts.isDefault) {
        await tx.salaryStructure.updateMany({ where: { companyId: opts.companyId }, data: { isDefault: false } });
      }

      return tx.salaryStructure.create({
        data: {
          companyId: opts.companyId,
          name: opts.name,
          isDefault: opts.isDefault,
          components: {
            create: opts.components.map((c) => ({
              companyId: opts.companyId,
              salaryComponentId: c.salaryComponentId,
              valueOverride: c.valueOverride,
              displayOrder: c.displayOrder,
            })),
          },
        },
        include: {
          components: { orderBy: { displayOrder: "asc" }, include: { component: true } },
        },
      });
    });
  }

  async updateStructure(companyId: bigint, id: bigint, opts: { name?: string; isDefault?: boolean; components?: CreateStructureOptions["components"] }) {
    return withTenant(this.db, companyId, async (tx) => {
      const existing = await tx.salaryStructure.findFirst({ where: { id, companyId } });
      if (!existing) throw new NotFoundError("Salary structure not found");

      if (opts.isDefault) {
        await tx.salaryStructure.updateMany({ where: { companyId }, data: { isDefault: false } });
      }

      if (opts.components !== undefined) {
        await tx.salaryStructureComponent.deleteMany({ where: { salaryStructureId: id } });
        await tx.salaryStructureComponent.createMany({
          data: opts.components.map((c) => ({
            companyId,
            salaryStructureId: id,
            salaryComponentId: c.salaryComponentId,
            valueOverride: c.valueOverride,
            displayOrder: c.displayOrder,
          })),
        });
      }

      return tx.salaryStructure.update({
        where: { id },
        data: { name: opts.name, isDefault: opts.isDefault },
        include: { components: { orderBy: { displayOrder: "asc" }, include: { component: true } } },
      });
    });
  }

  // ── employee salary assignments ──────────────────────────────────────────

  async listAssignments(companyId: bigint) {
    return withTenant(this.db, companyId, async (tx) =>
      tx.employeeSalaryAssignment.findMany({
        where: { companyId },
        orderBy: [{ effectiveFrom: "desc" }],
        include: {
          employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true, department: true } },
          structure: { select: { id: true, name: true } },
        },
      }),
    );
  }

  async assignSalary(opts: AssignSalaryOptions) {
    return withTenant(this.db, opts.companyId, async (tx) => {
      // Close any open assignment for this employee
      await tx.employeeSalaryAssignment.updateMany({
        where: {
          companyId: opts.companyId,
          employeeId: opts.employeeId,
          effectiveTo: null,
        },
        data: {
          effectiveTo: new Date(opts.effectiveFrom.getTime() - 86400000), // day before
        },
      });

      return tx.employeeSalaryAssignment.create({
        data: {
          companyId: opts.companyId,
          employeeId: opts.employeeId,
          salaryStructureId: opts.salaryStructureId,
          annualCtcPaise: opts.annualCtcPaise,
          effectiveFrom: opts.effectiveFrom,
        },
        include: {
          employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
          structure: { select: { id: true, name: true } },
        },
      });
    });
  }

  // ── used by payroll generation ───────────────────────────────────────────

  async getActiveAssignmentForPeriod(companyId: bigint, employeeId: bigint, periodStart: Date) {
    return withTenant(this.db, companyId, async (tx) =>
      tx.employeeSalaryAssignment.findFirst({
        where: {
          companyId,
          employeeId,
          effectiveFrom: { lte: periodStart },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: periodStart } }],
        },
        orderBy: { effectiveFrom: "desc" },
        include: {
          structure: {
            include: {
              components: {
                orderBy: { displayOrder: "asc" },
                include: { component: true },
              },
            },
          },
        },
      }),
    );
  }
}
