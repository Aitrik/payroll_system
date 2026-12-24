import type { SalaryCalculationType, Prisma, SalaryComponentType } from "@prisma/client";
import type { DbClient } from "../common/database/prisma.js";
import { withTenant } from "../common/database/prisma.js";
import { ConflictError, NotFoundError, ValidationError } from "../common/errors/app-error.js";
import { isBasicCode } from "../payroll/payroll-calculation.js";

export interface CreateComponentOptions {
  companyId: bigint;
  name: string;
  code: string;
  type: SalaryComponentType;
  calculationType: SalaryCalculationType;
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
  employeePublicId: string;
  effectiveFrom: Date;
  /** A structure with a CTC, or a monthly Basic with PF on or off. */
  salary: { salaryStructureId: bigint; annualCtcPaise: bigint } | { monthlyBasicPaise: bigint; pfApplicable: boolean };
}

const WITH_COMPONENTS = {
  components: { orderBy: { displayOrder: "asc" }, include: { component: true } },
} satisfies Prisma.SalaryStructureInclude;
export type StructureWithComponents = Prisma.SalaryStructureGetPayload<{ include: typeof WITH_COMPONENTS }> & {
  _count?: { assignments: number };
};

const WITH_DETAILS = {
  employee: { select: { publicId: true, employeeCode: true, firstName: true, lastName: true, department: true } },
  structure: { select: { name: true } },
} satisfies Prisma.EmployeeSalaryAssignmentInclude;
export type AssignmentWithDetails = Prisma.EmployeeSalaryAssignmentGetPayload<{ include: typeof WITH_DETAILS }>;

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
          ...WITH_COMPONENTS,
          _count: { select: { assignments: true } },
        },
      }),
    );
  }

  async getStructure(companyId: bigint, id: bigint) {
    return withTenant(this.db, companyId, async (tx) =>
      tx.salaryStructure.findFirst({
        where: { id, companyId },
        include: WITH_COMPONENTS,
      }),
    );
  }

  /** Rejects components that are repeated, belong to another company, or need a Basic that isn't there. */
  private async assertComponentsValid(tx: DbClient, companyId: bigint, ids: bigint[]) {
    if (new Set(ids).size !== ids.length) throw new ValidationError("A component can only be added to a structure once");
    const owned = await tx.salaryComponent.findMany({ where: { companyId, id: { in: ids } } });
    if (owned.length !== ids.length) throw new NotFoundError("Salary component not found");

    const hasBasic = owned.some((c) => c.type === "earning" && isBasicCode(c.code));
    const needsBasic = owned.find((c) => c.calculationType === "statutory_pf" || c.calculationType === "pct_of_basic");
    if (needsBasic && !hasBasic) {
      throw new ValidationError(`${needsBasic.name} is worked out from Basic. Add a component whose code starts with BASIC.`);
    }
  }

  async createStructure(opts: CreateStructureOptions) {
    if (opts.components.length === 0) throw new ValidationError("Structure must have at least one component");

    return withTenant(this.db, opts.companyId, async (tx) => {
      await this.assertComponentsValid(tx, opts.companyId, opts.components.map((c) => c.salaryComponentId));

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
        include: WITH_COMPONENTS,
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
        await this.assertComponentsValid(tx, companyId, opts.components.map((c) => c.salaryComponentId));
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
        include: WITH_COMPONENTS,
      });
    });
  }

  // ── employee salary assignments ──────────────────────────────────────────

  async listAssignments(companyId: bigint) {
    return withTenant(this.db, companyId, async (tx) =>
      tx.employeeSalaryAssignment.findMany({
        where: { companyId },
        // The same order payroll uses, so the salary shown is the salary paid.
        orderBy: [{ effectiveFrom: "desc" }, { id: "desc" }],
        include: WITH_DETAILS,
      }),
    );
  }

  async assignSalary(opts: AssignSalaryOptions) {
    return withTenant(this.db, opts.companyId, async (tx) => {
      const employee = await tx.employee.findFirst({ where: { publicId: opts.employeePublicId, companyId: opts.companyId }, select: { id: true } });
      if (!employee) throw new NotFoundError("Employee not found");
      if ("salaryStructureId" in opts.salary) {
        const { salaryStructureId: id } = opts.salary;
        const structure = await tx.salaryStructure.findFirst({ where: { id, companyId: opts.companyId }, select: { id: true } });
        if (!structure) throw new NotFoundError("Salary structure not found");
      }

      // Close any open assignment for this employee
      await tx.employeeSalaryAssignment.updateMany({
        where: {
          companyId: opts.companyId,
          employeeId: employee.id,
          effectiveTo: null,
        },
        data: {
          effectiveTo: new Date(opts.effectiveFrom.getTime() - 86400000), // day before
        },
      });

      return tx.employeeSalaryAssignment.create({
        data: {
          companyId: opts.companyId,
          employeeId: employee.id,
          annualCtcPaise: 0n,
          ...opts.salary,
          effectiveFrom: opts.effectiveFrom,
        },
        include: WITH_DETAILS,
      });
    });
  }
}
