import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { loginsApi } from "../api/logins.api";

const loginKeys = { all: ["logins"] as const, employee: (id: string) => ["logins", "employee", id] as const };

export const useEmployeeLogin = (id: string) =>
  useQuery({ queryKey: loginKeys.employee(id), queryFn: () => loginsApi.ofEmployee(id) });

/** Logins also show in the portal users table. */
function useRefreshLogins() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: loginKeys.all }),
      queryClient.invalidateQueries({ queryKey: ["users"] }),
    ]);
}

export function useResetPassword() {
  const refresh = useRefreshLogins();
  // The password must not stay in memory after the dialog closes.
  return useMutation({ mutationFn: loginsApi.resetPassword, meta: { silent: true }, gcTime: 0, onSuccess: () => void refresh() });
}

export function useSetLoginActive() {
  const refresh = useRefreshLogins();
  return useMutation({
    mutationFn: loginsApi.setActive,
    onSuccess: (_login, { target, active }) => {
      toast.success(active ? `${target.name} can sign in again` : `${target.name} can no longer sign in`);
      return refresh();
    },
  });
}
