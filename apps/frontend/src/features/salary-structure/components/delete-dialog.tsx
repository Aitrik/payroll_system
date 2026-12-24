import { toApiError } from "@/shared/api";
import { ConfirmDialog } from "@/shared/components/confirm-dialog";
import { useDeleteComponent, useDeleteStructure } from "../hooks/use-salary";

export interface Deleting {
  kind: "structure" | "component";
  id: string;
  name: string;
}

export function DeleteDialog({ item, onClose }: { item: Deleting; onClose: () => void }) {
  const structure = useDeleteStructure();
  const component = useDeleteComponent();
  const remove = item.kind === "structure" ? structure : component;
  return (
    <ConfirmDialog
      title={`Delete ${item.name}?`}
      description={
        <>
          {item.kind === "structure" ? "Nobody is paid by it now." : "No structure uses it."} Earlier salaries and payslips don't change.
          {remove.error && (
            <span role="alert" className="text-destructive mt-2 block">
              {toApiError(remove.error).message}
            </span>
          )}
        </>
      }
      confirmLabel={`Delete ${item.kind}`}
      loading={remove.isPending}
      onClose={onClose}
      onConfirm={() => remove.mutate(item.id, { onSuccess: onClose })}
    />
  );
}
