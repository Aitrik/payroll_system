import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { departmentKeys } from "@/features/departments";
import { salaryKeys } from "@/features/salary-structure";
import type { EmployeeQuery } from "../api/employees.api";
import { employeeKeys } from "../queries/employees.keys";
import { employeesService } from "../service/employees.service";

export const useEmployees = (query: EmployeeQuery) =>
  useQuery({
    queryKey: employeeKeys.list(query),
    queryFn: () => employeesService.list(query),
    placeholderData: keepPreviousData,
  });

export const useAllEmployees = () =>
  useQuery({ queryKey: employeeKeys.everyone, queryFn: employeesService.listAll });

export const useEmployee = (id: string) =>
  useQuery({ queryKey: employeeKeys.detail(id), queryFn: () => employeesService.get(id) });

export function useCreateEmployee() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: employeesService.create,
    meta: { silent: true },
    onSuccess: ({ employee, salaryError }) => {
      if (salaryError) {
        toast.warning(`${employee.name} was added, but the salary wasn't saved`, {
          description: `${salaryError} Open the employee and choose "Set salary".`,
          duration: Infinity,
          closeButton: true,
        });
      } else {
        toast.success(`${employee.name} added as ${employee.employeeCode}`);
      }
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: employeeKeys.all }),
        queryClient.invalidateQueries({ queryKey: salaryKeys.all }),
        queryClient.invalidateQueries({ queryKey: departmentKeys.all }),
      ]);
    },
  });
}

export function useUpdateEmployee() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: employeesService.update,
    meta: { silent: true },
    onSuccess: () => {
      toast.success("Changes saved");
      // Salaries and department counts show employee details too.
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: employeeKeys.all }),
        queryClient.invalidateQueries({ queryKey: salaryKeys.all }),
        queryClient.invalidateQueries({ queryKey: departmentKeys.all }),
      ]);
    },
  });
}
