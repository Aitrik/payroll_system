import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { EmployeeQuery } from "../api/employees.api";
import { employeeKeys } from "../queries/employees.keys";
import { employeesService } from "../service/employees.service";

export const useEmployees = (query: EmployeeQuery) =>
  useQuery({
    queryKey: employeeKeys.list(query),
    queryFn: () => employeesService.list(query),
    placeholderData: keepPreviousData,
  });

export const useAllEmployees = (enabled = true) =>
  useQuery({ queryKey: employeeKeys.everyone, queryFn: employeesService.listAll, enabled });

/** Names only, for dropdowns. Also for people who may not open employees. */
export const useEmployeeNames = () => useQuery({ queryKey: employeeKeys.names, queryFn: employeesService.names });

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
      // They show in counts, attendance and portal users too, and can be the person signed in.
      return queryClient.invalidateQueries();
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
      // Salaries, counts and attendance show employee details too.
      return queryClient.invalidateQueries();
    },
  });
}
