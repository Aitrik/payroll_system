import { completePermissions } from "@payroll/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormDialog } from "@/shared/components/form-dialog";
import { TextField } from "@/shared/components/form-fields";
import { useSaveRole } from "../hooks/use-roles";
import { roleFormSchema, type Role } from "../schemas/role.schemas";
import { PermissionList } from "./permission-list";

export function RoleForm({ role, onClose }: { role?: Role; onClose: () => void }) {
  const save = useSaveRole();
  const form = useForm({
    resolver: zodResolver(roleFormSchema),
    defaultValues: { name: role?.name ?? "", permissions: completePermissions(role?.permissions ?? []) },
  });
  return (
    <FormDialog
      as="sheet"
      title={role ? `Edit ${role.name}` : "Add role"}
      description={
        role?.userCount
          ? `Changes count at once for the ${role.userCount} ${role.userCount === 1 ? "person" : "people"} with this role.`
          : "Tick what people with this role can do. You then give it to them under Portal users."
      }
      form={form}
      submitLabel={role ? "Save role" : "Add role"}
      pending={save.isPending}
      error={save.error}
      onClose={onClose}
      onSubmit={(values) => save.mutate({ id: role?.id ?? null, values }, { onSuccess: onClose })}
    >
      <TextField control={form.control} name="name" label="Name" placeholder="For example, Accountant" autoFocus />
      <PermissionList control={form.control} />
      <p className="bg-info-soft text-info rounded-lg px-3 py-2.5 text-sm">
        Nobody except a company admin can change their own salary, record or attendance, whatever is ticked here. Employees always see their own payslips.
      </p>
    </FormDialog>
  );
}
