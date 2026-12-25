import { BASIC_ONLY, salaryService } from "@/features/salary-structure";
import { fetchAllPages, toApiError } from "@/shared/api";
import { employeesApi, type EmployeeQuery } from "../api/employees.api";
import type { EditEmployeeForm, Employee, NewEmployeeForm } from "../schemas/employee.schemas";

/** The backend wants these left out, not empty, when there is no value. */
function withoutEmptyChoices<T extends { gender: string; dateOfBirth: string }>(values: T) {
  return { ...values, gender: values.gender || undefined, dateOfBirth: values.dateOfBirth || undefined };
}

/** Terminated without a last working day: payroll can't tell what they are owed, so it leaves them out. */
export const missingLeavingDate = (employees: Employee[]) =>
  employees.filter((e) => e.status === "terminated" && !e.dateOfLeaving);

export const employeesService = {
  list: employeesApi.list,
  get: employeesApi.get,
  names: employeesApi.names,
  listAll: () => fetchAllPages(employeesApi.list),
  /** Every employee matching the filters, in the same order. */
  listMatching: (query: Omit<EmployeeQuery, "page" | "pageSize">) =>
    fetchAllPages((page) => employeesApi.list({ ...query, ...page })),

  /**
   * Adds the employee, then their salary. These are two requests, so the second can fail
   * alone: that is reported, because payroll would otherwise pay the person wrongly.
   */
  async create({ salaryStructureId, annualCtcRupees, monthlyBasicRupees, pfApplicable, loginId, workEmail, password, ...values }: NewEmployeeForm): Promise<{ employee: Employee; salaryError: string | null }> {
    const basicOnly = salaryStructureId === BASIC_ONLY;
    const employee = await employeesApi.create({
      ...withoutEmptyChoices(values),
      ...(loginId ? { loginId } : { workEmail, password }),
      // The employee record keeps whole rupees; the salary below keeps the exact amount.
      basicSalaryRupees: basicOnly ? Math.round(monthlyBasicRupees ?? 0) : 0,
      annualCtcRupees: basicOnly ? 0 : Math.round(annualCtcRupees ?? 0),
    });
    if (!salaryStructureId) return { employee, salaryError: null };
    try {
      await salaryService.assignSalary({
        employeeId: employee.id,
        salaryStructureId,
        annualCtcRupees,
        monthlyBasicRupees,
        pfApplicable,
        effectiveFrom: values.dateOfJoining,
      });
      return { employee, salaryError: null };
    } catch (error) {
      return { employee, salaryError: toApiError(error).message };
    }
  },

  update: ({ id, values }: { id: string; values: EditEmployeeForm }) =>
    employeesApi.update(id, withoutEmptyChoices(values)),
};
