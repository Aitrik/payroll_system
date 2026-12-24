import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { deductionsApi, type TaxTarget } from "../api/deductions.api";

const keys = {
  settings: ["deductions", "settings"] as const,
  tax: ({ employeeId, financialYear }: TaxTarget) => ["deductions", "tax", employeeId, financialYear] as const,
};
const RECALCULATE = { description: "Recalculate any draft payroll to use it." };

export const useDeductionSettings = (enabled = true) =>
  useQuery({ queryKey: keys.settings, queryFn: deductionsApi.settings, staleTime: 5 * 60_000, enabled });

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
