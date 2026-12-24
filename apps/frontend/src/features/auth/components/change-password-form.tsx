import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormError } from "@/shared/components/form-error";
import { PasswordField } from "@/shared/components/form-fields";
import { Button } from "@/shared/components/ui/button";
import { Form } from "@/shared/components/ui/form";
import { useChangePassword } from "../hooks/use-session";
import { changePasswordSchema } from "../schemas/auth.schemas";

interface ChangePasswordFormProps {
  currentLabel?: string;
  submitLabel?: string;
}

export function ChangePasswordForm({ currentLabel = "Current password", submitLabel = "Change password" }: ChangePasswordFormProps) {
  const change = useChangePassword();
  const form = useForm({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });
  return (
    <Form {...form}>
      <form noValidate className="space-y-4" onSubmit={form.handleSubmit((values) => change.mutate(values, { onSuccess: () => form.reset() }))}>
        <FormError error={change.error} />
        <PasswordField control={form.control} name="currentPassword" label={currentLabel} autoComplete="current-password" />
        <PasswordField control={form.control} name="newPassword" label="New password" hint="At least 8 characters." autoComplete="new-password" />
        <PasswordField control={form.control} name="confirmPassword" label="New password again" autoComplete="new-password" />
        <Button type="submit" loading={change.isPending}>
          {submitLabel}
        </Button>
      </form>
    </Form>
  );
}
