import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { toast } from "sonner";
import type { Permission } from "@/config/permissions";
import { setOnSessionExpired } from "@/shared/api";
import { authKeys } from "../queries/auth.keys";
import type { SessionUser } from "../schemas/auth.schemas";
import { authService } from "../service/auth.service";

export function useSession() {
  return useQuery({ queryKey: authKeys.session, queryFn: authService.getSession, staleTime: 5 * 60_000 });
}

/** The signed-in user. Only for screens behind the sign-in guard. */
export function useCurrentUser(): SessionUser {
  const { data } = useSession();
  if (!data) throw new Error("useCurrentUser needs a signed-in user");
  return data;
}

/** Checks what the person's role allows. With several permissions, one of them is enough. */
export function useCan(): (...anyOf: Permission[]) => boolean {
  const { data } = useSession();
  return (...anyOf) => anyOf.some((permission) => data?.permissions.includes(permission));
}

/** Forgets everything loaded for the previous user, including salaries. */
function useSwitchUser() {
  const queryClient = useQueryClient();
  return (user: SessionUser | null) => {
    queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== authKeys.session[0] });
    queryClient.setQueryData(authKeys.session, user);
  };
}

export function useLogin() {
  const switchUser = useSwitchUser();
  return useMutation({ mutationFn: authService.login, meta: { silent: true }, onSuccess: switchUser });
}

export function useRegister() {
  const switchUser = useSwitchUser();
  return useMutation({ mutationFn: authService.register, meta: { silent: true }, onSuccess: switchUser });
}

export function useLogout() {
  const switchUser = useSwitchUser();
  return useMutation({ mutationFn: authService.logout, onSuccess: () => switchUser(null) });
}

export function useChangePassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: authService.changePassword,
    meta: { silent: true },
    onSuccess: (user) => {
      toast.success("Your password is changed");
      queryClient.setQueryData(authKeys.session, user);
    },
  });
}

export function useSaveCompanyLogo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: authService.saveCompanyLogo,
    onSuccess: ({ logo }) => {
      toast.success(logo ? "Logo saved" : "Logo removed");
      queryClient.setQueryData<SessionUser | null>(authKeys.session, (user) => user && { ...user, companyLogo: logo });
    },
  });
}

export function useSaveCompanyAddress() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: authService.saveCompanyAddress,
    meta: { silent: true },
    onSuccess: ({ address }) => {
      toast.success(address ? "Address saved" : "Address removed");
      queryClient.setQueryData<SessionUser | null>(authKeys.session, (user) => user && { ...user, companyAddress: address });
    },
  });
}

/** Sends the user back to sign-in when the backend ends the session. */
export function useSessionExpiry() {
  const queryClient = useQueryClient();
  useEffect(() => {
    setOnSessionExpired(() => {
      queryClient.setQueryData(authKeys.session, null);
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== authKeys.session[0] });
    });
    return () => setOnSessionExpired(() => {});
  }, [queryClient]);
}
