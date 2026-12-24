import { MutationCache, QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { toApiError } from "@/shared/api";

declare module "@tanstack/react-query" {
  interface Register {
    /** silent: the screen shows the error itself, so no toast. */
    mutationMeta: { silent?: boolean };
  }
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (count, error) => {
        const { status } = toApiError(error);
        return count < 2 && (status === 0 || status >= 500);
      },
    },
  },
  mutationCache: new MutationCache({
    onError: (error, _variables, _context, mutation) => {
      if (!mutation.meta?.silent) toast.error(toApiError(error).message);
    },
  }),
});
