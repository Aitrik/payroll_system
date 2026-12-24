import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { departmentKeys } from "../queries/departments.keys";
import { departmentsService } from "../service/departments.service";

export const useDepartments = () => useQuery({ queryKey: departmentKeys.all, queryFn: departmentsService.list });

/** The list as dropdown choices. Employees store the name, so the name is the value. */
export function useDepartmentOptions() {
  const { data = [] } = useDepartments();
  return data.map(({ name }) => ({ value: name, label: name }));
}

export function useSaveDepartment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: departmentsService.save,
    meta: { silent: true },
    onSuccess: (department, { id }) => {
      toast.success(id ? `Renamed to ${department.name}` : `${department.name} added`);
      // A new name also shows on employees, salaries and the dashboard.
      return queryClient.invalidateQueries(id ? undefined : { queryKey: departmentKeys.all });
    },
  });
}

export function useDeleteDepartment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: departmentsService.remove,
    onSuccess: () => {
      toast.success("Department deleted");
      return queryClient.invalidateQueries({ queryKey: departmentKeys.all });
    },
  });
}
