import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { rolesApi } from "../api/roles.api";

const ROLES_KEY = ["roles"] as const;

export const useRoles = (enabled = true) => useQuery({ queryKey: ROLES_KEY, queryFn: rolesApi.list, enabled });

/** Roles also show in the portal users table and on employees' login panels. */
function useRoleChange<Input, Result>(mutationFn: (input: Input) => Promise<Result>, message: (input: Input) => string, silent: boolean) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    meta: { silent },
    onSuccess: (_result, input) => {
      toast.success(message(input));
      return Promise.all([ROLES_KEY, ["users"], ["logins"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
  });
}

export const useSaveRole = () => useRoleChange(rolesApi.save, ({ id, values }) => (id ? `${values.name} saved` : `${values.name} added`), true);
export const useDeleteRole = () => useRoleChange(rolesApi.remove, ({ name }) => `${name} deleted`, false);
export const useGiveRole = () => useRoleChange(rolesApi.give, ({ name }) => `${name}'s role is changed`, true);
