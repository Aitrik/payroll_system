import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useRoles } from "@/features/roles";
import { FormDialog } from "@/shared/components/form-dialog";
import { PasswordField, SelectField, TextField } from "@/shared/components/form-fields";
import { useCreateUser } from "../hooks/use-users";
import { newUserSchema } from "../schemas/user.schemas";

export function AddUserDialog({ onClose }: { onClose: () => void }) {
  const create = useCreateUser();
  const { data: roles = [] } = useRoles();
  const form = useForm({
    resolver: zodResolver(newUserSchema),
    defaultValues: { firstName: "", lastName: "", email: "", password: "", roleId: "" },
  });

  return (
    <FormDialog
      title="Add portal user"
      description="For people who aren't on your payroll. Add everyone else under Employees: they get a login there, and you can then change their role."
      form={form}
      submitLabel="Add user"
      pending={create.isPending}
      error={create.error}
      onClose={onClose}
      onSubmit={(values) => create.mutate(values, { onSuccess: onClose })}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField control={form.control} name="firstName" label="First name" autoFocus />
        <TextField control={form.control} name="lastName" label="Last name" />
      </div>
      <TextField control={form.control} name="email" label="Work email" type="email" autoComplete="off" />
      <PasswordField
        control={form.control}
        name="password"
        label="First password"
        hint="At least 8 characters. They choose their own when they first sign in."
        autoComplete="new-password"
      />
      <SelectField
        control={form.control}
        name="roleId"
        label="Role"
        placeholder="Choose a role"
        options={roles.filter((r) => r.kind !== "employee").map((r) => ({ value: r.id, label: r.name }))}
        hint="What each role can do is under Roles."
      />
    </FormDialog>
  );
}
