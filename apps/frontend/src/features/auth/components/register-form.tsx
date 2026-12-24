import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { FormError } from "@/shared/components/form-error";
import { PasswordField, TextField } from "@/shared/components/form-fields";
import { LogoPicker } from "@/shared/components/logo-picker";
import { Button } from "@/shared/components/ui/button";
import { Form } from "@/shared/components/ui/form";
import { useRegister } from "../hooks/use-session";
import { registerFormSchema } from "../schemas/auth.schemas";

export function RegisterForm() {
  const register = useRegister();
  const form = useForm({
    resolver: zodResolver(registerFormSchema),
    defaultValues: { companyName: "", companyLogo: null as string | null, firstName: "", lastName: "", email: "", password: "", confirmPassword: "" },
  });

  return (
    <Form {...form}>
      <form noValidate onSubmit={form.handleSubmit((values) => register.mutate(values))} className="space-y-4">
        <FormError error={register.error} />
        <TextField control={form.control} name="companyName" label="Company name" autoComplete="organization" autoFocus />
        <Controller
          control={form.control}
          name="companyLogo"
          render={({ field }) => (
            <LogoPicker
              label={
                <>
                  Company logo <span className="text-muted-foreground font-normal">(optional)</span>
                </>
              }
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField control={form.control} name="firstName" label="First name" autoComplete="given-name" />
          <TextField control={form.control} name="lastName" label="Last name" autoComplete="family-name" />
        </div>
        <TextField control={form.control} name="email" label="Work email" type="email" autoComplete="username" />
        <div className="grid gap-4 sm:grid-cols-2">
          <PasswordField
            control={form.control}
            name="password"
            label="Password"
            hint="At least 8 characters."
            autoComplete="new-password"
          />
          <PasswordField control={form.control} name="confirmPassword" label="Repeat password" autoComplete="new-password" />
        </div>
        <Button type="submit" className="w-full" loading={register.isPending}>
          Create company
        </Button>
      </form>
    </Form>
  );
}
