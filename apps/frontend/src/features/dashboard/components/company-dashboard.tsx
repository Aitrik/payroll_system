import { Banknote, ShieldCheck, Users, Wallet } from "lucide-react";
import { useMemo } from "react";
import { useCan } from "@/features/auth";
import { useDomains, useVms } from "@/features/business";
import { useDeductionSettings } from "@/features/deductions";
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
import { attentionItems, deductionsItem, headcountByDepartment, onPayroll, renewalItems } from "../service/dashboard.service";
import { AttentionPanel } from "./attention-panel";

export function CompanyDashboard() {
  const employees = useAllEmployees();
  const runs = usePayrollRuns();
  const salaryQuery = useCurrentSalaries();
  const salaries = salaryQuery.data;

  const can = useCan();
  const canSeeBusiness = can("business.manage");
  const domains = useDomains({ enabled: canSeeBusiness });
  const vms = useVms({ enabled: canSeeBusiness });
  // If this fails to load, only its reminder is missing.
  const deductions = useDeductionSettings(can("payroll.settings"));
  const needsDeductions = deductions.data?.isSet === false;

  const items = useMemo(() => {
    if (!employees.data || !runs.data || !salaries) return undefined;
    const payroll = attentionItems(employees.data, salaries, runs.data);
    if (needsDeductions) payroll.push(deductionsItem);
    if (!canSeeBusiness) return payroll;
    return domains.data && vms.data ? [...renewalItems(domains.data, vms.data), ...payroll] : undefined;
  }, [employees.data, runs.data, salaries, canSeeBusiness, needsDeductions, domains.data, vms.data]);
  const departments = useMemo(() => employees.data && headcountByDepartment(employees.data), [employees.data]);

  const failed = [employees, runs, salaryQuery, domains, vms].find((query) => query.error && !query.data);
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
