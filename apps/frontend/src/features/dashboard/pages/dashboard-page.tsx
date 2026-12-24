import { useCan, useCurrentUser } from "@/features/auth";
import { Page } from "@/shared/components/page";
import { CompanyDashboard } from "../components/company-dashboard";
import { EmployeeDashboard } from "../components/employee-dashboard";

export default function DashboardPage() {
  const user = useCurrentUser();
  const can = useCan();
  return (
    <Page title="Dashboard" description={`Welcome back, ${user.firstName}.`}>
      {can("payroll.manage") ? <CompanyDashboard /> : <EmployeeDashboard />}
    </Page>
  );
}
