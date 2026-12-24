import { Banknote, Play, ReceiptIndianRupee, Trash2, Users, Wallet } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { ConfirmDialog } from "@/shared/components/confirm-dialog";
import { Page } from "@/shared/components/page";
import { Panel } from "@/shared/components/panel";
import { StatCard } from "@/shared/components/stat-card";
import { EmptyState, ErrorState, PageLoader } from "@/shared/components/states";
import { StatusBadge } from "@/shared/components/status-badge";
import { Button } from "@/shared/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/components/ui/select";
import { formatDate, formatRupees } from "@/shared/utils/format";
import { formatPeriod } from "@/shared/utils/period";
import { PayBreakdown } from "../components/pay-breakdown";
import { PayrollLinesTable } from "../components/payroll-lines-table";
import { PayrollTrend } from "../components/payroll-trend";
import { RunPayrollDialog } from "../components/run-payroll-dialog";
import { useDeletePayroll, usePayrollRun, usePayrollRuns } from "../hooks/use-payroll";
import type { PayrollRun } from "../schemas/payroll.schemas";
import { percentChange } from "../service/payroll.service";

export default function PayrollPage() {
  const [params, setParams] = useSearchParams();
  const { data: runs, error, refetch } = usePayrollRuns();
  const [dialog, setDialog] = useState<"run" | "delete" | null>(null);
  const remove = useDeletePayroll();

  const summary = runs?.find((run) => run.id === params.get("run")) ?? runs?.[0];
  const detail = usePayrollRun(summary?.id);
  const showRun = (id: string) => setParams({ run: id }, { replace: true });

  const runButton = (
    <Button size="sm" onClick={() => setDialog("run")}>
      <Play />
      Run payroll
    </Button>
  );

  return (
    <Page
      title="Payroll"
      description={
        summary ? `${formatPeriod(summary.period)}, generated ${formatDate(summary.generatedAt)}` : "Work out pay and download payslips."
      }
      actions={runs && runs.length > 0 && runButton}
    >
      {error && !runs ? (
        <Panel>
          <ErrorState error={error} onRetry={refetch} />
        </Panel>
      ) : !runs ? (
        <PageLoader />
      ) : !summary ? (
        <Panel>
          <EmptyState
            icon={Banknote}
            title="No payroll yet"
            description="Add your employees and give each one a salary, then run your first month."
            action={runButton}
          />
        </Panel>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={summary.id} onValueChange={showRun}>
              <SelectTrigger size="sm" aria-label="Month">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {runs.map((run) => (
                  <SelectItem key={run.id} value={run.id}>
                    {formatPeriod(run.period)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <StatusBadge tone={summary.status === "locked" ? "success" : "info"}>
              {summary.status === "locked" ? "Locked" : "Draft"}
            </StatusBadge>
            {summary.status !== "locked" && (
              <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setDialog("delete")}>
                <Trash2 />
                Delete run
              </Button>
            )}
          </div>

          <RunStats run={summary} previous={runs[runs.indexOf(summary) + 1]} />
          <div className="grid gap-4 lg:grid-cols-3">
            <PayrollTrend runs={runs} className="lg:col-span-2" />
            <PayBreakdown run={detail.data} />
          </div>
          <PayrollLinesTable key={summary.id} run={detail.data} error={detail.error} onRetry={detail.refetch} />
        </>
      )}

      {dialog === "run" && runs && (
        <RunPayrollDialog runs={runs} onClose={() => setDialog(null)} onCreated={showRun} />
      )}
      {dialog === "delete" && summary && (
        <ConfirmDialog
          title={`Delete payroll for ${formatPeriod(summary.period)}?`}
          description={`This removes the run and its ${summary.employeeCount} payslips. It can't be undone, but you can run the month again.`}
          confirmLabel="Delete run"
          loading={remove.isPending}
          onClose={() => setDialog(null)}
          onConfirm={() => remove.mutate(summary.id, { onSuccess: () => setDialog(null) })}
        />
      )}
    </Page>
  );
}

function RunStats({ run, previous }: { run: PayrollRun; previous: PayrollRun | undefined }) {
  const change = (current: number, before: number | undefined) => {
    const percent = percentChange(current, before);
    return percent === undefined || !previous
      ? undefined
      : { percent, comparedTo: `vs ${formatPeriod(previous.period, "short")}` };
  };
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="Gross pay"
        icon={Banknote}
        value={formatRupees(run.totalGrossRupees)}
        change={change(run.totalGrossRupees, previous?.totalGrossRupees)}
      />
      <StatCard
        label="Deductions"
        icon={ReceiptIndianRupee}
        value={formatRupees(run.totalDeductionsRupees)}
        change={change(run.totalDeductionsRupees, previous?.totalDeductionsRupees)}
      />
      <StatCard
        label="Net pay"
        icon={Wallet}
        value={formatRupees(run.totalNetRupees)}
        change={change(run.totalNetRupees, previous?.totalNetRupees)}
      />
      <StatCard
        label="Employees paid"
        icon={Users}
        value={run.employeeCount}
        change={change(run.employeeCount, previous?.employeeCount)}
      />
    </div>
  );
}
