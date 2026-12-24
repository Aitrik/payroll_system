import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { totpCodeSchema, useCurrentUser, useEnrollMfa, useVerifyMfa } from "@/features/auth";
import { FormError } from "@/shared/components/form-error";
import { TextField } from "@/shared/components/form-fields";
import { Panel } from "@/shared/components/panel";
import { StatusBadge } from "@/shared/components/status-badge";
import { Button } from "@/shared/components/ui/button";
import { Form } from "@/shared/components/ui/form";

export function MfaPanel() {
  const { mfaEnabled } = useCurrentUser();
  const enroll = useEnrollMfa();
  const verify = useVerifyMfa();
  const form = useForm({ resolver: zodResolver(z.object({ code: totpCodeSchema })), defaultValues: { code: "" } });

  return (
    <Panel
      title="Two-step sign-in"
      description="Asks for a code from your phone as well as your password."
      actions={<StatusBadge tone={mfaEnabled ? "success" : "warning"}>{mfaEnabled ? "On" : "Off"}</StatusBadge>}
    >
      {mfaEnabled ? (
        <p className="text-muted-foreground text-sm">
          Your account is protected. You sign in with your password and a code; Google sign-in is off for this account.
        </p>
      ) : !enroll.data ? (
        <Button variant="outline" size="sm" loading={enroll.isPending} onClick={() => enroll.mutate()}>
          Set up
        </Button>
      ) : (
        <div className="flex flex-col gap-6 sm:flex-row">
          <img src={enroll.data.qrCodeDataUrl} alt="QR code for your authenticator app" className="size-40 rounded-lg border bg-white" />
          <Form {...form}>
            <form
              noValidate
              className="flex-1 space-y-4"
              onSubmit={form.handleSubmit(({ code }) =>
                verify.mutate(code, { onSuccess: () => toast.success("Two-step sign-in is on") }),
              )}
            >
              <ol className="text-muted-foreground list-decimal space-y-1 pl-4 text-sm">
                <li>Open an authenticator app, such as Google Authenticator.</li>
                <li>
                  Scan the code, or type this key:{" "}
                  <span className="text-foreground font-mono break-all select-all">{enroll.data.secret}</span>
                </li>
                <li>Enter the 6-digit code it shows.</li>
              </ol>
              <FormError error={verify.error} />
              <TextField control={form.control} name="code" label="Code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} />
              <Button type="submit" size="sm" loading={verify.isPending}>
                Turn on
              </Button>
              <p className="text-muted-foreground text-[13px]">
                Keep access to this app. There is no way to reset it from here yet.
              </p>
            </form>
          </Form>
        </div>
      )}
    </Panel>
  );
}
