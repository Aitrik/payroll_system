import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { toast } from "sonner";
import { useCan } from "@/features/auth";
import { salaryKeys } from "../queries/salary.keys";
import { currentSalaries, salaryService } from "../service/salary.service";

export const useSalaryComponents = () =>
  useQuery({ queryKey: salaryKeys.components, queryFn: salaryService.listComponents });

export const useSalaryStructures = (enabled = true) =>
  useQuery({ queryKey: salaryKeys.structures, queryFn: salaryService.listStructures, enabled });

export const useSalaryAssignments = (enabled = true) =>
  useQuery({ queryKey: salaryKeys.assignments, queryFn: salaryService.listAssignments, enabled });

export const useEmployeeOptions = (enabled = true) =>
  useQuery({ queryKey: salaryKeys.employeeOptions, queryFn: salaryService.listEmployeeOptions, enabled });

/** Every employee's salary as of today, by employee ID. Not loaded for people who may not see salaries. */
export function useCurrentSalaries() {
  const { data: assignments, error, refetch } = useSalaryAssignments(useCan()("salaries.view"));
  const data = useMemo(() => assignments && currentSalaries(assignments), [assignments]);
  return { data, error: data ? null : error, refetch };
}

function useSalaryMutation<V, R>(mutationFn: (variables: V) => Promise<R>, message: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    meta: { silent: true },
    onSuccess: () => {
      toast.success(message);
      return queryClient.invalidateQueries({ queryKey: salaryKeys.all });
    },
  });
}

export const useSaveComponent = () => useSalaryMutation(salaryService.saveComponent, "Component saved");
export const useSaveStructure = () => useSalaryMutation(salaryService.saveStructure, "Salary structure saved");
export const useDeleteComponent = () => useSalaryMutation(salaryService.deleteComponent, "Component deleted");
export const useDeleteStructure = () => useSalaryMutation(salaryService.deleteStructure, "Salary structure deleted");
export const useAssignSalary = () => useSalaryMutation(salaryService.assignSalary, "Salary saved");
