import { Banknote, ShieldCheck, Users, Wallet } from "lucide-react";
import { useMemo } from "react";
import { useAllEmployees } from "@/features/employees";
import { PayrollTrend, usePayrollRuns } from "@/features/payroll";
import { useCurrentSalaries } from "@/features/salary-structure";
import { BarList } from "@/shared/components/bar-list";
import { Panel } from "@/shared/components/panel";
import { StatCard } from "@/shared/components/stat-card";
import { EmptyState, ErrorState } from "@/shared/components/states";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { formatRupees } from "@/shared/utils/format";
import { formatPeriod } from "@/shared/utils/period";
import { attentionItems, headcountByDepartment, onPayroll } from "../service/dashboard.service";
import { AttentionPanel } from "./attention-panel";

export function CompanyDashboard() {
  const employees = useAllEmployees();
  const runs = usePayrollRuns();
  const salaryQuery = useCurrentSalaries();
  const salaries = salaryQuery.data;

  const items = useMemo(
    () => (employees.data && runs.data && salaries ? attentionItems(employees.data, salaries, runs.data) : undefined),
    [employees.data, runs.data, salaries],
  );
  const departments = useMemo(() => employees.data && headcountByDepartment(employees.data), [employees.data]);

  const failed = [employees, runs, salaryQuery].find((query) => query.error && !query.data);
  if (failed) {
    return (
      <Panel>
        <ErrorState error={failed.error} onRetry={() => failed.refetch()} />
      </Panel>
    );
  }

  const people = employees.data ? onPayroll(employees.data) : [];
  const withPf = people.filter((e) => salaries?.get(e.id)?.hasPf).length;
  const latest = runs.data?.[0];
  const latestHint = latest ? formatPeriod(latest.period) : "No payroll yet";

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Employees" icon={Users} loading={!employees.data} value={people.length} hint="Currently employed" />
        <StatCard
          label="With PF"
          icon={ShieldCheck}
          loading={!employees.data || !salaries}
          value={withPf}
          hint={`${people.length - withPf} without PF`}
        />
        <StatCard
          label="Last gross pay"
          icon={Banknote}
          loading={!runs.data}
          value={latest ? formatRupees(latest.totalGrossRupees) : "—"}
          hint={latestHint}
        />
        <StatCard
          label="Last net pay"
          icon={Wallet}
          loading={!runs.data}
          value={latest ? formatRupees(latest.totalNetRupees) : "—"}
          hint={latestHint}
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        {runs.data ? <PayrollTrend runs={runs.data} className="lg:col-span-2" /> : <Skeleton className="h-80 lg:col-span-2" />}
        <Panel title="Employees by department">
          {!departments ? (
            <Skeleton className="h-48 w-full" />
          ) : departments.length === 0 ? (
            <EmptyState title="No employees yet" />
          ) : (
            <BarList data={departments} />
          )}
        </Panel>
      </div>
      <AttentionPanel items={items} />
    </>
  );
}
