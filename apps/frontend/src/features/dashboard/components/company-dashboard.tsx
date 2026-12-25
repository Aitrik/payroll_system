import { Banknote, CalendarCheck, Users, Wallet } from "lucide-react";
import { useMemo } from "react";
import { ROUTES } from "@/config/routes";
import { useAttendance } from "@/features/attendance";
import { useCan } from "@/features/auth";
import { useClients, useDomains, useProjects, useVms } from "@/features/business";
import { useDeductionSettings } from "@/features/deductions";
import { useAllEmployees } from "@/features/employees";
import { PayrollTrend, usePayrollRuns } from "@/features/payroll";
import { useCurrentSalaries } from "@/features/salary-structure";
import { BarList } from "@/shared/components/bar-list";
import { Panel } from "@/shared/components/panel";
import { StatCard } from "@/shared/components/stat-card";
import { EmptyState, ErrorState } from "@/shared/components/states";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { formatRupees, todayIso } from "@/shared/utils/format";
import { formatPeriod } from "@/shared/utils/period";
import { attentionItems, deductionsItem, headcountByDepartment, renewalItems } from "../service/dashboard.service";
import { onPayroll } from "../service/on-payroll";
import { AttentionPanel } from "./attention-panel";
import { BusinessStats } from "./business-stats";

/** Only loads and shows what the person's role allows. */
export function CompanyDashboard() {
  const can = useCan();
  const sees = {
    employees: can("employees.view"),
    salaries: can("salaries.view"),
    payroll: can("payroll.prepare", "payroll.confirm"),
    attendance: can("attendance.view"),
    business: can("business.view"),
  };
  const editsEmployees = can("employees.manage");

  const employees = useAllEmployees(sees.employees);
  const runs = usePayrollRuns(sees.payroll);
  const salaryQuery = useCurrentSalaries();
  const salaries = salaryQuery.data;
  const today = todayIso();
  const attendance = useAttendance({ from: today, to: today }, sees.attendance);
  const clients = useClients({ enabled: sees.business });
  const projects = useProjects({ enabled: sees.business });
  const domains = useDomains({ enabled: sees.business });
  const vms = useVms({ enabled: sees.business });
  // If this fails to load, only its reminder is missing.
  const needsDeductions = useDeductionSettings().data?.isSet === false && can("settings.manage");

  const items = useMemo(() => {
    const loading =
      (sees.employees && !employees.data) || (sees.payroll && !runs.data) || (sees.salaries && !salaries) || (sees.business && !(domains.data && vms.data));
    if (loading) return undefined;
    return [
      ...renewalItems(domains.data ?? [], vms.data ?? []),
      ...attentionItems({ employees: employees.data ?? [], salaries, runs: runs.data, editsEmployees }),
      ...(needsDeductions ? [deductionsItem] : []),
    ];
  }, [employees.data, runs.data, salaries, domains.data, vms.data, needsDeductions, editsEmployees, sees.employees, sees.payroll, sees.salaries, sees.business]);
  const departments = useMemo(() => employees.data && headcountByDepartment(employees.data), [employees.data]);

  const failed = [employees, runs, salaryQuery, clients, projects, domains, vms].find((query) => query.error && !query.data);
  if (failed) {
    return (
      <Panel>
        <ErrorState error={failed.error} onRetry={() => failed.refetch()} />
      </Panel>
    );
  }

  const people = employees.data ? onPayroll(employees.data) : [];
  const latest = runs.data?.[0];
  const latestHint = latest ? formatPeriod(latest.period) : "No payroll yet";
  const days = attendance.data?.employees.flatMap((p) => p.days) ?? [];
  const count = (...statuses: string[]) => days.filter((d) => statuses.includes(d.status)).length;

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:auto-cols-fr xl:grid-flow-col xl:grid-cols-none">
        {sees.employees && <StatCard label="Employees" color="people" icon={Users} loading={!employees.data} value={people.length} to={ROUTES.employees} />}
        {/* Null means the company doesn't use attendance. */}
        {sees.attendance && attendance.data !== null && !attendance.error && (
          <StatCard
            label="Present today"
            to={ROUTES.attendance}
            color="attendance"
            icon={CalendarCheck}
            loading={!attendance.data}
            value={count("present", "half_day")}
          />
        )}
        {sees.payroll && (
          <>
            <StatCard label="Last gross pay" to={ROUTES.payroll} color="gross" icon={Banknote} loading={!runs.data} value={latest ? formatRupees(latest.totalGrossRupees) : "—"} hint={latestHint} />
            <StatCard label="Last net pay" to={ROUTES.payroll} color="net" icon={Wallet} loading={!runs.data} value={latest ? formatRupees(latest.totalNetRupees) : "—"} hint={latestHint} />
          </>
        )}
      </div>
      {sees.business && <BusinessStats clients={clients.data} projects={projects.data} domains={domains.data} vms={vms.data} />}
      {(sees.payroll || sees.employees) && (
        <div className="grid gap-4 lg:grid-cols-3">
          {sees.payroll && (runs.data ? <PayrollTrend runs={runs.data} className="lg:col-span-2" /> : <Skeleton className="h-80 lg:col-span-2" />)}
          {sees.employees && (
            <Panel title="Employees by department" className={sees.payroll ? undefined : "lg:col-span-2"}>
              {!departments ? (
                <Skeleton className="h-48 w-full" />
              ) : departments.length === 0 ? (
                <EmptyState title="No employees yet" />
              ) : (
                <BarList data={departments} />
              )}
            </Panel>
          )}
        </div>
      )}
      {(sees.payroll || editsEmployees || sees.business) && <AttentionPanel items={items} />}
    </>
  );
}
