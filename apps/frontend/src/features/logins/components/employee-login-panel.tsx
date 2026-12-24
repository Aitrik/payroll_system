import { useState } from "react";
import { DetailList } from "@/shared/components/detail-list";
import { Panel } from "@/shared/components/panel";
import { ErrorState } from "@/shared/components/states";
import { StatusBadge } from "@/shared/components/status-badge";
import { Button } from "@/shared/components/ui/button";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { useEmployeeLogin } from "../hooks/use-logins";
import type { Login } from "../schemas/login.schemas";
import { LoginDialog, type LoginAction } from "./login-dialogs";

const passwordText = (login: Login) => (login.mustChangePassword ? "Temporary, to be replaced at next sign-in" : "Chosen by them");

export function EmployeeLoginPanel({ employeeId, name, hasLeft }: { employeeId: string; name: string; hasLeft: boolean }) {
  const { data: login, error, refetch } = useEmployeeLogin(employeeId);
  const [action, setAction] = useState<LoginAction | null>(null);
  const isOff = login?.status === "inactive";

  return (
    <Panel
      title="Login"
      actions={
        login && (
          <div className="flex flex-wrap gap-2">
            {!isOff && (
              <Button variant="outline" size="sm" onClick={() => setAction("reset")}>
                Reset password
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => setAction(isOff ? "on" : "off")}>
              {isOff ? "Turn on" : "Turn off"}
            </Button>
          </div>
        )
      }
    >
      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : !login ? (
        <Skeleton className="h-16 w-full" />
      ) : (
        <div className="space-y-4">
          {hasLeft && !isOff && (
            <p className="bg-warning-soft text-warning rounded-lg px-3 py-2.5 text-sm">They have left but can still sign in and see their payslips.</p>
          )}
          <DetailList
            items={[
              { label: "Email", value: login.email },
              { label: "Can sign in", value: <StatusBadge tone={isOff ? "secondary" : "success"}>{isOff ? "Off" : "On"}</StatusBadge> },
              { label: "Password", value: passwordText(login) },
              { label: "Two-step sign-in", value: login.mfaEnabled ? "On" : "Off" },
            ]}
          />
        </div>
      )}
      {action && <LoginDialog target={{ type: "employee", id: employeeId, name }} action={action} onClose={() => setAction(null)} />}
    </Panel>
  );
}
