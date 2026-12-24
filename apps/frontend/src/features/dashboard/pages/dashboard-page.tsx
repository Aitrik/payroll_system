import { FileText } from "lucide-react";
import { useCan, useCurrentUser } from "@/features/auth";
import { Page } from "@/shared/components/page";
import { Panel } from "@/shared/components/panel";
import { EmptyState } from "@/shared/components/states";
import { CompanyDashboard } from "../components/company-dashboard";

export default function DashboardPage() {
  const user = useCurrentUser();
  const can = useCan();
  return (
    <Page title="Dashboard" description={`Welcome back, ${user.firstName}.`}>
      {can("payroll.manage") ? (
        <CompanyDashboard />
      ) : (
        <Panel>
          <EmptyState
            icon={FileText}
            title="Your payslips aren't here yet"
            description="Viewing your own payslips is coming later. Until then, ask HR for a copy."
          />
        </Panel>
      )}
    </Page>
  );
}
