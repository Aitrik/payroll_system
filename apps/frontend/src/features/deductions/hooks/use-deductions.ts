import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useCan } from "@/features/auth";
import { deductionsApi, type TaxTarget } from "../api/deductions.api";

const keys = {
  settings: ["deductions", "settings"] as const,
  tax: ({ employeeId, financialYear }: TaxTarget) => ["deductions", "tax", employeeId, financialYear] as const,
};
const RECALCULATE = { description: "Recalculate any draft payroll to use it." };

/** Not loaded for people who may only see salaries. */
export function useDeductionSettings() {
  const enabled = useCan()("settings.manage", "masters.manage", "payroll.prepare", "payroll.confirm");
  return useQuery({ queryKey: keys.settings, queryFn: deductionsApi.settings, staleTime: 5 * 60_000, enabled });
}

/** The states that have professional tax, for places where people work. */
export function useStateOptions() {
  const { data } = useDeductionSettings();
  const options = [...(data?.states ?? []).map((s) => ({ value: s.code, label: s.name })), { value: "NONE", label: "No professional tax" }];
  const company = options.find((o) => o.value === data?.professionalTaxState)?.label;
  const sameAsCompany = company ? `Same as company (${company})` : "Same as company";
  return { options, sameAsCompany, nameOf: (state: string | null) => options.find((o) => o.value === state)?.label ?? sameAsCompany };
}

export function useSaveDeductionSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deductionsApi.saveSettings,
    meta: { silent: true },
    onSuccess: (settings) => {
      toast.success("Payroll deductions saved", RECALCULATE);
      queryClient.setQueryData(keys.settings, settings);
    },
  });
}

export const useEmployeeTax = (target: TaxTarget) =>
  useQuery({ queryKey: keys.tax(target), queryFn: () => deductionsApi.tax(target) });

export function useSaveEmployeeTax() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deductionsApi.saveTax,
    meta: { silent: true },
    onSuccess: (tax, { target }) => {
      toast.success("Income tax details saved", RECALCULATE);
      queryClient.setQueryData(keys.tax(target), tax);
    },
  });
}
