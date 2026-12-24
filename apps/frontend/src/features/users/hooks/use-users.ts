import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { UserQuery } from "../api/users.api";
import { userKeys } from "../queries/users.keys";
import { usersService } from "../service/users.service";

export const useUsers = (query: UserQuery) =>
  useQuery({ queryKey: userKeys.list(query), queryFn: () => usersService.list(query), placeholderData: keepPreviousData });

export function useCreateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: usersService.create,
    meta: { silent: true },
    onSuccess: (user) => {
      toast.success(`${user.name} can now sign in`);
      return queryClient.invalidateQueries({ queryKey: userKeys.all });
    },
  });
}
