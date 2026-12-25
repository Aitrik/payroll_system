import { Banknote, FileText, ReceiptIndianRupee, Wallet } from "lucide-react";
import { Link } from "react-router";
import { ROUTES } from "@/config/routes";
import { useMyPayslips } from "@/features/payroll";
import { Panel } from "@/shared/components/panel";
import { StatCard } from "@/shared/components/stat-card";
import { EmptyState, ErrorState } from "@/shared/components/states";
import { Button } from "@/shared/components/ui/button";
import { formatRupees } from "@/shared/utils/format";
import { formatPeriod } from "@/shared/utils/period";

export function EmployeeDashboard() {
  const { data, error, refetch } = useMyPayslips();
  if (error && !data) {
    return (
      <Panel>
        <ErrorState error={error} onRetry={refetch} />
      </Panel>
    );
  }
  const latest = data?.[0];
  if (data && !latest) {
    return (
      <Panel>
        <EmptyState icon={FileText} title="No payslips yet" description="Your first one appears here once your company has finished that month's payroll." />
      </Panel>
    );
  }
  const card = { to: ROUTES.payslips, loading: !latest, hint: latest && formatPeriod(latest.run.period) };
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard {...card} label="Net pay" color="net" icon={Wallet} value={formatRupees(latest?.line.netSalaryRupees ?? 0)} />
        <StatCard {...card} label="Gross pay" color="gross" icon={Banknote} value={formatRupees(latest?.line.grossSalaryRupees ?? 0)} />
        <StatCard {...card} label="Deductions" color="deductions" icon={ReceiptIndianRupee} value={formatRupees(latest?.line.deductionsRupees ?? 0)} />
      </div>
      <Button variant="outline" size="sm" asChild>
        <Link to={ROUTES.payslips}>
          <FileText />
          See all payslips
        </Link>
      </Button>
    </>
  );
}
