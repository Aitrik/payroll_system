import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "@/shared/components/confirm-dialog";
import { FormError } from "@/shared/components/form-error";
import { Button } from "@/shared/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/shared/components/ui/dialog";
import { useResetPassword, useSetLoginActive } from "../hooks/use-logins";
import type { LoginTarget } from "../schemas/login.schemas";

export type LoginAction = "reset" | "on" | "off";

interface LoginDialogProps {
  target: LoginTarget;
  action: LoginAction;
  onClose: () => void;
}

export function LoginDialog({ target, action, onClose }: LoginDialogProps) {
  if (action === "reset") return <ResetPasswordDialog target={target} onClose={onClose} />;
  return <ActiveDialog target={target} active={action === "on"} onClose={onClose} />;
}

function ActiveDialog({ target, active, onClose }: { target: LoginTarget; active: boolean; onClose: () => void }) {
  const setActive = useSetLoginActive();
  return (
    <ConfirmDialog
      title={active ? `Turn on ${target.name}'s login?` : `Turn off ${target.name}'s login?`}
      description={
        active
          ? "They can sign in again with the password they had."
          : "They are signed out everywhere and can't sign in, so they can't open old payslips either. Their records stay, and you can turn it on again."
      }
      confirmLabel={active ? "Turn on" : "Turn off"}
      tone={active ? "default" : "destructive"}
      loading={setActive.isPending}
      onConfirm={() => setActive.mutate({ target, active }, { onSuccess: onClose })}
      onClose={onClose}
    />
  );
}

function ResetPasswordDialog({ target, onClose }: { target: LoginTarget; onClose: () => void }) {
  const reset = useResetPassword();
  const [copied, setCopied] = useState(false);
  const password = reset.data?.temporaryPassword;

  if (!password) {
    return (
      <ConfirmDialog
        title={`Reset ${target.name}'s password?`}
        description={
          <>
            They are signed out everywhere, and you get a temporary password to give them. They choose their own when they sign in.
            {reset.error && <FormError error={reset.error} />}
          </>
        }
        confirmLabel="Reset password"
        tone="default"
        loading={reset.isPending}
        onConfirm={() => reset.mutate(target)}
        onClose={onClose}
      />
    );
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Temporary password</DialogTitle>
          <DialogDescription>Give this to {target.name} yourself. It isn't shown again.</DialogDescription>
        </DialogHeader>
        <div className="bg-muted flex items-center justify-between gap-3 rounded-lg border p-3">
          <span className="font-mono text-lg select-all">{password}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void navigator.clipboard.writeText(password).then(() => setCopied(true))}
          >
            {copied ? <Check /> : <Copy />}
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
        <Button onClick={onClose}>Done</Button>
      </DialogContent>
    </Dialog>
  );
}
