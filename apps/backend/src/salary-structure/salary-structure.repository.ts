import type { SalaryCalculationType, Prisma, SalaryComponentType } from "@prisma/client";
import { refuseOwn } from "../common/context/request-context.js";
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

/** Salaries that are still being paid, or will be. People who have left don't count. */
const inUse = () => ({
  OR: [{ effectiveTo: null }, { effectiveTo: { gte: new Date(new Date().toISOString().slice(0, 10)) } }],
  employee: { status: { not: "terminated" } },
}) satisfies Prisma.EmployeeSalaryAssignmentWhereInput;

const WITH_COMPONENTS = {
  components: { orderBy: { displayOrder: "asc" }, include: { component: true } },
} satisfies Prisma.SalaryStructureInclude;
export type StructureWithComponents = Prisma.SalaryStructureGetPayload<{ include: typeof WITH_COMPONENTS }> & {
  _count?: { assignments: number };
};

const WITH_DETAILS = {
  employee: { select: { publicId: true, employeeCode: true, firstName: true, lastName: true, department: true } },
  structure: {
    select: { name: true, components: { where: { component: { calculationType: "statutory_pf" } }, select: { id: true } } },
  },
} satisfies Prisma.EmployeeSalaryAssignmentInclude;
export type AssignmentWithDetails = Prisma.EmployeeSalaryAssignmentGetPayload<{ include: typeof WITH_DETAILS }>;

export class SalaryStructureRepository {
  constructor(private readonly db: DbClient) {}

  // ── salary components ────────────────────────────────────────────────────

  async listComponents(companyId: bigint) {
    return withTenant(this.db, companyId, async (tx) =>
      tx.salaryComponent.findMany({
        where: { companyId, isActive: true },
        orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
        include: { _count: { select: { structureItems: { where: { structure: { isActive: true } } } } } },
      }),
    );
  }

  async createComponent(opts: CreateComponentOptions) {
    const existing = await withTenant(this.db, opts.companyId, async (tx) =>
      tx.salaryComponent.findFirst({
        where: { companyId: opts.companyId, code: opts.code.toUpperCase(), isActive: true },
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
      const existing = await tx.salaryComponent.findFirst({ where: { id, companyId, isActive: true } });
      if (!existing) throw new NotFoundError("Salary component not found");
      return tx.salaryComponent.update({ where: { id }, data });
    });
  }

  /** Removes a component no structure uses. One that old payslips or salaries need is only hidden. */
  async deleteComponent(companyId: bigint, id: bigint) {
    return withTenant(this.db, companyId, async (tx) => {
      const component = await tx.salaryComponent.findFirst({
        where: { id, companyId, isActive: true },
        include: {
          structureItems: { select: { structure: { select: { name: true, isActive: true } } } },
          _count: { select: { lineComponents: true } },
        },
      });
      if (!component) throw new NotFoundError("Salary component not found");
      const usedBy = component.structureItems.filter((i) => i.structure.isActive).map((i) => i.structure.name);
      if (usedBy.length > 0) {
        throw new ConflictError(`${component.name} is used in ${usedBy.join(", ")}. Remove it from there first.`);
      }
      if (component.structureItems.length > 0 || component._count.lineComponents > 0) {
        await tx.salaryComponent.update({ where: { id }, data: { isActive: false } });
      } else {
        await tx.salaryComponent.delete({ where: { id } });
      }
    });
  }

  // ── salary structures ────────────────────────────────────────────────────

  async listStructures(companyId: bigint) {
    return withTenant(this.db, companyId, async (tx) =>
      tx.salaryStructure.findMany({
        where: { companyId, isActive: true },
        orderBy: { name: "asc" },
        include: {
          ...WITH_COMPONENTS,
          _count: { select: { assignments: { where: inUse() } } },
        },
      }),
    );
  }

  async getStructure(companyId: bigint, id: bigint) {
    return withTenant(this.db, companyId, async (tx) =>
      tx.salaryStructure.findFirst({
        where: { id, companyId, isActive: true },
        include: WITH_COMPONENTS,
      }),
    );
  }

  /** Rejects components that are repeated, belong to another company, or need a Basic that isn't there. */
  private async assertComponentsValid(tx: DbClient, companyId: bigint, ids: bigint[]) {
    if (new Set(ids).size !== ids.length) throw new ValidationError("A component can only be added to a structure once");
    const owned = await tx.salaryComponent.findMany({ where: { companyId, id: { in: ids }, isActive: true } });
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
      const existing = await tx.salaryStructure.findFirst({ where: { id, companyId, isActive: true } });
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

  /** Removes a structure nobody is paid by. One that earlier salaries need is only hidden. */
  async deleteStructure(companyId: bigint, id: bigint) {
    return withTenant(this.db, companyId, async (tx) => {
      const structure = await tx.salaryStructure.findFirst({
        where: { id, companyId, isActive: true },
        include: { _count: { select: { assignments: true } } },
      });
      if (!structure) throw new NotFoundError("Salary structure not found");
      const paid = await tx.employeeSalaryAssignment.findMany({
        where: { ...inUse(), companyId, salaryStructureId: id }, distinct: ["employeeId"], select: { employeeId: true },
      });
      if (paid.length > 0) {
        throw new ConflictError(`${paid.length} employee(s) are paid by ${structure.name}. Give them another salary first.`);
      }
      if (structure._count.assignments > 0) {
        await tx.salaryStructure.update({ where: { id }, data: { isActive: false, isDefault: false } });
      } else {
        await tx.salaryStructure.delete({ where: { id } });
      }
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
      const employee = await tx.employee.findFirst({ where: { publicId: opts.employeePublicId, companyId: opts.companyId }, select: { id: true, userId: true } });
      if (!employee) throw new NotFoundError("Employee not found");
      refuseOwn(employee.userId, "salary");
      if ("salaryStructureId" in opts.salary) {
        const { salaryStructureId: id } = opts.salary;
        const structure = await tx.salaryStructure.findFirst({ where: { id, companyId: opts.companyId, isActive: true }, select: { id: true } });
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
