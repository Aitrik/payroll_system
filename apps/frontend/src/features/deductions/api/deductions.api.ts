import { apiRequest, ENDPOINTS } from "@/shared/api";
import { deductionSettingsSchema, employeeTaxSchema, type SettingsForm, type TaxForm } from "../schemas/deduction.schemas";

export interface TaxTarget {
  employeeId: string;
  financialYear: string;
}
const taxUrl = ({ employeeId, financialYear }: TaxTarget) => ENDPOINTS.payroll.tax(employeeId, financialYear);

export const deductionsApi = {
  settings: () => apiRequest({ url: ENDPOINTS.payroll.settings }, deductionSettingsSchema),
  saveSettings: (values: SettingsForm) =>
    apiRequest(
      { url: ENDPOINTS.payroll.settings, method: "PUT", data: { ...values, professionalTaxState: values.professionalTaxState || null } },
      deductionSettingsSchema,
    ),
  tax: (target: TaxTarget) => apiRequest({ url: taxUrl(target) }, employeeTaxSchema),
  saveTax: ({ target, values }: { target: TaxTarget; values: TaxForm }) =>
    apiRequest(
      {
        url: taxUrl(target),
        method: "PUT",
        data: {
          method: values.method,
          fixedMonthlyRupees: values.fixedMonthlyRupees ?? 0,
          earlierIncomeRupees: values.earlierIncomeRupees ?? 0,
          earlierTdsRupees: values.earlierTdsRupees ?? 0,
        },
      },
      employeeTaxSchema,
    ),
};
