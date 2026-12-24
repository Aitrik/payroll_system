import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useSearchParams } from "react-router";
import { FormError } from "@/shared/components/form-error";
import { PasswordField, TextField } from "@/shared/components/form-fields";
import { Button } from "@/shared/components/ui/button";
import { Form } from "@/shared/components/ui/form";
import { GOOGLE_ERRORS } from "../constants/google-errors";
import { useLogin } from "../hooks/use-session";
import { loginFormSchema } from "../schemas/auth.schemas";
import { authService } from "../service/auth.service";

export function LoginForm() {
  const [params] = useSearchParams();
  const login = useLogin();
  const form = useForm({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { email: "", password: "", totpCode: "" },
  });

  const needsCode = authService.needsMfaCode(login.error);
  const googleError = params.get("error");
  // Asking for the code is a step, not a failure, unless a code was already sent.
  const error =
    login.error && !(needsCode && !login.variables?.totpCode)
      ? login.error
      : !login.isIdle || !googleError
        ? null
        : (GOOGLE_ERRORS[googleError] ?? GOOGLE_ERRORS.google_failed);

  // The guard around this page moves on as soon as there is a session.
  return (
    <Form {...form}>
      <form noValidate onSubmit={form.handleSubmit((values) => login.mutate(values))} className="space-y-4">
        <FormError error={error} />
        <TextField control={form.control} name="email" label="Email" type="email" autoComplete="username" autoFocus />
        <PasswordField control={form.control} name="password" label="Password" autoComplete="current-password" />
        {(needsCode || form.getValues("totpCode")) && (
          <TextField
            control={form.control}
            name="totpCode"
            label="Authentication code"
            hint="Open your authenticator app for the 6-digit code."
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            autoFocus
          />
        )}
        <Button type="submit" className="w-full" loading={login.isPending}>
          Sign in
        </Button>
        <div className="text-muted-foreground flex items-center gap-3 text-[13px]">
          <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
        </div>
        <Button variant="outline" className="w-full" asChild>
          <a href={authService.googleUrl}>
            <img src="/images/google.svg" alt="" className="size-4" />
            Continue with Google
          </a>
        </Button>
      </form>
    </Form>
  );
}
