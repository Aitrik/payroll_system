import { ChangePasswordForm } from "@/features/auth";
import { Panel } from "@/shared/components/panel";

export function PasswordPanel() {
  return (
    <Panel title="Password" description="Changing it signs you out on your other devices.">
      <div className="max-w-sm">
        <ChangePasswordForm />
      </div>
    </Panel>
  );
}
