import { useMutation, useQueryClient } from "@tanstack/react-query";
import { authKeys } from "../queries/auth.keys";
import { authService } from "../service/auth.service";

export function useEnrollMfa() {
  return useMutation({ mutationFn: authService.enrollMfa });
}

export function useVerifyMfa() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: authService.verifyMfa,
    meta: { silent: true },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: authKeys.session }),
  });
}
