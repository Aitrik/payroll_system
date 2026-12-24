import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormDialog } from "@/shared/components/form-dialog";
import { PasswordField, SelectField, TextField } from "@/shared/components/form-fields";
import { useCreateUser } from "../hooks/use-users";
import { newUserSchema } from "../schemas/user.schemas";

const ROLES = [
  { value: "hr", label: "HR" },
  { value: "company_admin", label: "Company admin" },
];

export function AddUserDialog({ onClose }: { onClose: () => void }) {
  const create = useCreateUser();
  const form = useForm({
    resolver: zodResolver(newUserSchema),
    defaultValues: { firstName: "", lastName: "", email: "", password: "", role: "hr" as const },
  });

  return (
    <FormDialog
      title="Add portal user"
      description="For people who run payroll. Employees get their account when you add them under Employees."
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
        name="role"
        label="Role"
        options={ROLES}
        hint="HR can manage employees and payroll. Admins can also add portal users."
      />
    </FormDialog>
  );
}
