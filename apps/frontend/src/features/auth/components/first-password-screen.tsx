import { Button } from "@/shared/components/ui/button";
import { useLogout } from "../hooks/use-session";
import { AuthLayout } from "./auth-layout";
import { ChangePasswordForm } from "./change-password-form";

/** Shown instead of the app while someone still has a password another person chose. */
export function FirstPasswordScreen() {
  const logout = useLogout();
  return (
    <AuthLayout
      title="Choose your own password"
      description="Someone else set the password you just used. Pick one that only you know."
      footer={
        <Button variant="link" className="h-auto p-0" loading={logout.isPending} onClick={() => logout.mutate()}>
          Sign out
        </Button>
      }
    >
      <ChangePasswordForm currentLabel="Password you were given" submitLabel="Save and continue" />
    </AuthLayout>
  );
}
