import { Compass } from "lucide-react";
import { COMPANY_DASHBOARD } from "@/config/permissions";
import { CheckInCard } from "@/features/attendance";
import { useCan, useCurrentUser } from "@/features/auth";
import { Page } from "@/shared/components/page";
import { Panel } from "@/shared/components/panel";
import { EmptyState } from "@/shared/components/states";
import { CompanyDashboard } from "../components/company-dashboard";
import { EmployeeDashboard } from "../components/employee-dashboard";

export default function DashboardPage() {
  const user = useCurrentUser();
  const can = useCan();
  const seesCompany = can(...COMPANY_DASHBOARD);
  return (
    <Page title="Dashboard" description={`Welcome back, ${user.firstName}.`}>
      {can("own.attendance") && <CheckInCard />}
      {seesCompany ? (
        <CompanyDashboard />
      ) : can("own.payslips") ? (
        <EmployeeDashboard />
      ) : (
        <Panel>
          <EmptyState icon={Compass} title="Choose a page from the menu" description="It shows everything your role can open." />
        </Panel>
      )}
    </Page>
  );
}
