import { CircleAlert } from "lucide-react";
import { toApiError } from "@/shared/api";

export function FormError({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <div role="alert" className="bg-danger-soft text-destructive flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm">
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{typeof error === "string" ? error : toApiError(error).message}</span>
    </div>
  );
}
