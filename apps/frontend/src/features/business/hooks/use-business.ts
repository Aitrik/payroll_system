import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { businessKeys, type ResourceName } from "../queries/business.keys";
import { businessService } from "../service/business.service";

export const useClients = ({ enabled = true } = {}) =>
  useQuery({ queryKey: businessKeys.list("clients"), queryFn: businessService.clients.list, enabled });
export const useProjects = ({ enabled = true } = {}) =>
  useQuery({ queryKey: businessKeys.list("projects"), queryFn: businessService.projects.list, enabled });
export const useDomains = ({ enabled = true } = {}) =>
  useQuery({ queryKey: businessKeys.list("domains"), queryFn: businessService.domains.list, enabled });
export const useVms = ({ enabled = true } = {}) =>
  useQuery({ queryKey: businessKeys.list("vms"), queryFn: businessService.vms.list, enabled });

/** Names and counts show on the other pages too, so every list is loaded again after a change. */
function useChange<Input, Result>(change: (input: Input) => Promise<Result>, message: (result: Result, input: Input) => string, silent = false) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    meta: { silent },
    onSuccess: (result, input) => {
      toast.success(message(result, input));
      return queryClient.invalidateQueries({ queryKey: businessKeys.all });
    },
  });
}

const saved = (row: { name: string }, { id }: { id: string | null }) => (id ? "Changes saved" : `${row.name} added`);
export const useSaveClient = () => useChange(businessService.clients.save, saved, true);
export const useSaveProject = () => useChange(businessService.projects.save, saved, true);
export const useSaveDomain = () => useChange(businessService.domains.save, saved, true);
export const useSaveVm = () => useChange(businessService.vms.save, saved, true);

export const useDeleteRecord = (resource: ResourceName) =>
  useChange(
    ({ id }: { id: string; name: string }) => businessService[resource].remove(id),
    (_, { name }) => `${name} deleted`,
  );
