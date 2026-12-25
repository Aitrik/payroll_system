import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { FormDialog } from "@/shared/components/form-dialog";
import { SelectField } from "@/shared/components/form-fields";
import { describeRole } from "../constants/permission-groups";
import { useGiveRole, useRoles } from "../hooks/use-roles";

const schema = z.object({ roleId: z.string().min(1, "Choose a role") });

interface ChangeRoleDialogProps {
  user: { id: string; name: string; roleId: string; isEmployee: boolean };
  onClose: () => void;
}

export function ChangeRoleDialog({ user, onClose }: ChangeRoleDialogProps) {
  const give = useGiveRole();
  const { data: roles = [] } = useRoles();
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { roleId: user.roleId } });
  const chosen = roles.find((r) => r.id === form.watch("roleId"));
  // The Employee role shows nothing to someone without an employee record.
  const choices = roles.filter((r) => user.isEmployee || r.kind !== "employee");
  return (
    <FormDialog
      title={`Role of ${user.name}`}
      description={user.isEmployee ? "They keep their salary, payslips and attendance with any role." : "What they can see and do in the app."}
      form={form}
      submitLabel="Save role"
      pending={give.isPending}
      error={give.error}
      onClose={onClose}
      onSubmit={({ roleId }) => (roleId === user.roleId ? onClose() : give.mutate({ userId: user.id, roleId, name: user.name }, { onSuccess: onClose }))}
    >
      <SelectField control={form.control} name="roleId" label="Role" options={choices.map((r) => ({ value: r.id, label: r.name }))} />
      {chosen && <p className="text-muted-foreground text-sm">{describeRole(chosen)}.</p>}
      {chosen?.kind === "admin" && chosen.id !== user.roleId && (
        <p className="bg-warning-soft text-warning rounded-lg px-3 py-2.5 text-sm">
          They will see everyone's salary and can change anything, including other admins' logins.
        </p>
      )}
    </FormDialog>
  );
}
