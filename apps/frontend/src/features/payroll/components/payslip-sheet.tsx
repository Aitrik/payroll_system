import { Download } from "lucide-react";
import { DetailList } from "@/shared/components/detail-list";
import { Person } from "@/shared/components/person";
import { Button } from "@/shared/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/shared/components/ui/sheet";
import { formatRupees } from "@/shared/utils/format";
import { formatPeriod } from "@/shared/utils/period";
import { useDownloadPayslips } from "../hooks/use-payroll";
import type { PayrollLine, PayslipRun } from "../schemas/payroll.schemas";
import { hasNoSalary, paidDaysText } from "../service/payroll.service";

interface PayslipSheetProps {
  run: PayslipRun;
  line: PayrollLine;
  onClose: () => void;
}

export function PayslipSheet({ run, line, onClose }: PayslipSheetProps) {
  const download = useDownloadPayslips();
  const rows = (type: "earning" | "deduction") =>
    line.salaryComponents.filter((c) => c.componentType === type).map((c) => ({ key: c.id, label: c.componentName, amount: c.amountRupees }));
  const noStructure = line.salaryComponents.length === 0;
  const noSalary = hasNoSalary(line);

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="border-b p-5">
          <SheetTitle>{run.status === "locked" ? "Payslip" : "Draft payslip"}</SheetTitle>
          <SheetDescription>{formatPeriod(run.period)}</SheetDescription>
        </SheetHeader>
        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          <Person
            name={line.employeeName}
            detail={[line.employeeCode, line.designation, line.department].filter(Boolean).join(" · ")}
          />
          {line.paidDays !== null && (
            <DetailList
              items={[
                { label: "Paid days", value: paidDaysText(line) },
                { label: "Unpaid leave", value: line.unpaidLeaveDays ? `${line.unpaidLeaveDays} days` : "None" },
              ]}
            />
          )}
          {noSalary && (
            <p className="bg-warning-soft text-warning rounded-lg px-3 py-2.5 text-sm">
              No salary was set, so only the Basic on the employee record was used, without PF.
            </p>
          )}
          <Amounts
            title="Earnings"
            rows={noStructure ? [{ key: "basic", label: "Basic", amount: line.basicSalaryRupees }] : rows("earning")}
            totalLabel="Gross pay"
            total={line.grossSalaryRupees}
          />
          <Amounts title="Deductions" rows={rows("deduction")} totalLabel="Total deductions" total={line.deductionsRupees} />
          <div className="bg-muted flex items-center justify-between rounded-xl border p-4">
            <span className="text-sm font-medium">Net pay</span>
            <span className="text-xl font-semibold tracking-tight">{formatRupees(line.netSalaryRupees)}</span>
          </div>
        </div>
        <div className="border-t px-5 py-4">
          <Button className="w-full" loading={download.isPending} onClick={() => download.mutate({ run, lines: [line] })}>
            <Download />
            Download PDF
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

interface AmountsProps {
  title: string;
  rows: { key: string; label: string; amount: number }[];
  totalLabel: string;
  total: number;
}

function Amounts({ title, rows, totalLabel, total }: AmountsProps) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      <dl className="space-y-2 text-sm">
        {rows.map((row) => (
          <div key={row.key} className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="tabular-nums">{formatRupees(row.amount)}</dd>
          </div>
        ))}
        {rows.length === 0 && <p className="text-muted-foreground">None</p>}
        <div className="flex justify-between gap-4 border-t pt-2 font-medium">
          <dt>{totalLabel}</dt>
          <dd className="tabular-nums">{formatRupees(total)}</dd>
        </div>
      </dl>
    </section>
  );
}
