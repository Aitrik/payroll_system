import { Banknote, CalendarMinus, CircleCheck, Gift, LockOpen, Play, ReceiptIndianRupee, RefreshCw, Trash2, Users, Wallet } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { useCan } from "@/features/auth";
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
import { AttendanceNotice } from "../components/attendance-notice";
import { AdjustmentsSheet } from "../components/adjustments-sheet";
import { PayBreakdown } from "../components/pay-breakdown";
import { PayrollLinesTable } from "../components/payroll-lines-table";
import { PayrollTrend } from "../components/payroll-trend";
import { RunPayrollDialog } from "../components/run-payroll-dialog";
import { LeftOutNotice } from "../components/left-out-notice";
import { ReopenDialog } from "../components/reopen-dialog";
import { UnpaidLeaveSheet } from "../components/unpaid-leave-sheet";
import { useConfirmPayroll, useDeletePayroll, usePayrollRun, usePayrollRuns, useRecalculatePayroll } from "../hooks/use-payroll";
import type { PayrollRun } from "../schemas/payroll.schemas";
import { lineIssue, percentChange } from "../service/payroll.service";

export default function PayrollPage() {
  const [params, setParams] = useSearchParams();
  const { data: runs, error, refetch } = usePayrollRuns();
  const [dialog, setDialog] = useState<"run" | "delete" | "confirm" | "reopen" | "leave" | "adjustments" | null>(null);
  const remove = useDeletePayroll();
  const confirm = useConfirmPayroll();
  const recalculate = useRecalculatePayroll();
  const can = useCan();
  const [canPrepare, canConfirm] = [can("payroll.prepare"), can("payroll.confirm")];

  const summary = runs?.find((run) => run.id === params.get("run")) ?? runs?.[0];
  const detail = usePayrollRun(summary?.id);
  const issues = detail.data?.lines.filter(lineIssue).length ?? 0;
  const showRun = (id: string) => setParams({ run: id }, { replace: true });

  const runButton = canPrepare && (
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
              {summary.status === "locked" ? "Confirmed" : "Draft"}
            </StatusBadge>
            <span className="text-muted-foreground text-[13px]">
              {summary.lockedAt
                ? `Since ${formatDate(summary.lockedAt)}. Employees can see their payslips.`
                : canConfirm
                  ? "Confirm it when it's final, so employees can see their payslips."
                  : "Employees see their payslips once it is confirmed."}
            </span>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {summary.status === "locked" ? (
                canConfirm && (
                  <Button variant="ghost" size="sm" onClick={() => setDialog("reopen")}>
                    <LockOpen />
                    Reopen
                  </Button>
                )
              ) : (
                <>
                  {canPrepare && (
                    <>
                      <Button variant="ghost" size="sm" onClick={() => setDialog("delete")}>
                        <Trash2 />
                        Delete run
                      </Button>
                      <Button variant="ghost" size="sm" loading={recalculate.isPending} onClick={() => recalculate.mutate(summary.id)}>
                        <RefreshCw />
                        Recalculate
                      </Button>
                      <Button variant="outline" size="sm" disabled={!detail.data} onClick={() => setDialog("leave")}>
                        <CalendarMinus />
                        Unpaid leave
                      </Button>
                      <Button variant="outline" size="sm" disabled={!detail.data} onClick={() => setDialog("adjustments")}>
                        <Gift />
                        Bonuses and deductions
                      </Button>
                    </>
                  )}
                  {canConfirm && (
                    <Button variant="success" size="sm" disabled={!detail.data} onClick={() => setDialog("confirm")}>
                      <CircleCheck />
                      Confirm payroll
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>

          {summary.status !== "locked" && can("employees.view") && <LeftOutNotice />}
          {summary.status !== "locked" && canPrepare && detail.data && (
            <AttendanceNotice run={detail.data} onReview={() => setDialog("leave")} />
          )}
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
      {dialog === "adjustments" && detail.data && <AdjustmentsSheet run={detail.data} onClose={() => setDialog(null)} />}
      {dialog === "leave" && detail.data && <UnpaidLeaveSheet run={detail.data} onClose={() => setDialog(null)} />}
      {dialog === "reopen" && summary && <ReopenDialog run={summary} onClose={() => setDialog(null)} />}
      {dialog === "confirm" && summary && (
        <ConfirmDialog
          title={`Confirm payroll for ${formatPeriod(summary.period)}?`}
          description={
            <>
              Its {summary.employeeCount} payslips become final, and each employee can see their own.
              {issues > 0 && (
                <span className="bg-warning-soft text-warning mt-3 block rounded-lg px-3 py-2.5">
                  {issues === 1 ? "1 payslip needs" : `${issues} payslips need`} a look first. See the Check column.
                </span>
              )}
            </>
          }
          tone="success"
          confirmLabel="Confirm payroll"
          loading={confirm.isPending}
          onClose={() => setDialog(null)}
          onConfirm={() => confirm.mutate(summary.id, { onSuccess: () => setDialog(null) })}
        />
      )}
      {dialog === "delete" && summary && (
        <ConfirmDialog
          title={`Delete payroll for ${formatPeriod(summary.period)}?`}
          description={`This removes the run and its ${summary.employeeCount} payslips. It can't be undone, but you can run the month again. Unpaid leave, bonuses and deductions you entered are kept.`}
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
        color="gross"
        icon={Banknote}
        value={formatRupees(run.totalGrossRupees)}
        change={change(run.totalGrossRupees, previous?.totalGrossRupees)}
      />
      <StatCard
        label="Deductions"
        color="deductions"
        icon={ReceiptIndianRupee}
        value={formatRupees(run.totalDeductionsRupees)}
        change={change(run.totalDeductionsRupees, previous?.totalDeductionsRupees)}
      />
      <StatCard
        label="Net pay"
        color="net"
        icon={Wallet}
        value={formatRupees(run.totalNetRupees)}
        change={change(run.totalNetRupees, previous?.totalNetRupees)}
      />
      <StatCard
        label="Employees paid"
        color="people"
        icon={Users}
        value={run.employeeCount}
        change={change(run.employeeCount, previous?.employeeCount)}
      />
    </div>
  );
}
