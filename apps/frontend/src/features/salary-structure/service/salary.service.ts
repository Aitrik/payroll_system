import { fetchAllPages } from "@/shared/api";
import { formatRupees, todayIso } from "@/shared/utils/format";
import { salaryApi } from "../api/salary.api";
import { hasOwnValue } from "../constants/calculation-types";
import { BASIC_ONLY } from "../constants/pay-options";
import type { AssignForm, ComponentForm, SalaryAssignment, SalaryComponent, SalaryInput, SalaryStructure, StructureForm } from "../schemas/salary.schemas";

export const salaryService = {
  listComponents: async () => (await salaryApi.components()).data,
  listStructures: async () => (await salaryApi.structures()).data,
  listAssignments: async () => (await salaryApi.assignments()).data,
  listEmployeeOptions: () => fetchAllPages(salaryApi.employeeOptions),

  async saveComponent({ id, displayOrder, values }: { id: string | null; displayOrder: number; values: ComponentForm }) {
    const defaultValue = hasOwnValue(values.calculationType) ? (values.defaultValue ?? 0) : 0;
    return (await salaryApi.saveComponent(id, { ...values, defaultValue, displayOrder })).data;
  },

  async saveStructure({ id, values }: { id: string | null; values: StructureForm }) {
    const components = values.components.map((row, index) => ({ ...row, displayOrder: index + 1 }));
    return (await salaryApi.saveStructure(id, { ...values, components })).data;
  },

  async assignSalary(values: AssignForm): Promise<void> {
    const { employeeId, effectiveFrom } = values;
    await salaryApi.assign(
      values.salaryStructureId === BASIC_ONLY
        ? { employeeId, effectiveFrom, monthlyBasicRupees: values.monthlyBasicRupees, pfApplicable: values.pfApplicable }
        : { employeeId, effectiveFrom, salaryStructureId: values.salaryStructureId, annualCtcRupees: values.annualCtcRupees },
    );
  },
};

export function structureHasPf(structure: SalaryStructure): boolean {
  return structure.components.some((c) => c.component.calculationType === "statutory_pf");
}

/** The value a structure uses for a component: its own, or the component's default. */
export function describeValue(component: SalaryComponent, override: number | null = null): string {
  if (!hasOwnValue(component.calculationType)) return "Automatic";
  const value = override ?? component.defaultValue;
  return component.calculationType === "flat" ? `₹${value.toLocaleString("en-IN")}` : `${value}%`;
}

/** Sorts percentages first, then rupees, then automatic ones, because their numbers can't be compared. */
export function compareValues(a: SalaryComponent, b: SalaryComponent): number {
  const unit = (c: SalaryComponent) => (!hasOwnValue(c.calculationType) ? 2 : c.calculationType === "flat" ? 1 : 0);
  return unit(a) - unit(b) || a.defaultValue - b.defaultValue;
}

/** Pay as people say it: "₹6,00,000 a year", or "₹15,000 a month" for Basic only. */
export function describeSalary({ monthlyBasicRupees, annualCtcRupees }: SalaryAssignment): string {
  return monthlyBasicRupees !== null ? `${formatRupees(monthlyBasicRupees)} a month` : `${formatRupees(annualCtcRupees)} a year`;
}

/** Starting values of `SalaryFields`, from the person's current salary or, failing that, their employee record. */
export function salaryDefaults(
  current: SalaryAssignment | undefined,
  record?: { annualCtcRupees: number; basicSalaryRupees: number },
  defaultStructureId = "",
): SalaryInput {
  const basic = current ? current.monthlyBasicRupees : record?.basicSalaryRupees;
  const ctc = current?.annualCtcRupees || record?.annualCtcRupees;
  const unset = basic && !ctc ? BASIC_ONLY : defaultStructureId;
  return {
    salaryStructureId: current ? (current.salaryStructureId ?? BASIC_ONLY) : unset,
    annualCtcRupees: ctc ? String(ctc) : "",
    monthlyBasicRupees: basic ? String(basic) : "",
    pfApplicable: current?.pfApplicable ?? false,
  };
}

export interface CurrentSalary {
  assignment: SalaryAssignment;
  hasPf: boolean;
}

/** Each employee's salary on the given day. Later and ended assignments are left out. */
export function currentSalaries(
  assignments: SalaryAssignment[],
  structures: SalaryStructure[],
  today = todayIso(),
): Map<string, CurrentSalary> {
  const pfStructures = new Set(structures.filter(structureHasPf).map((s) => s.id));
  const result = new Map<string, CurrentSalary>();
  for (const assignment of assignments) {
    const active = assignment.effectiveFrom <= today && (!assignment.effectiveTo || assignment.effectiveTo >= today);
    const known = result.get(assignment.employeeId);
    if (active && (!known || known.assignment.effectiveFrom < assignment.effectiveFrom)) {
      result.set(assignment.employeeId, { assignment, hasPf: assignment.pfApplicable || pfStructures.has(assignment.salaryStructureId ?? "") });
    }
  }
  return result;
}
