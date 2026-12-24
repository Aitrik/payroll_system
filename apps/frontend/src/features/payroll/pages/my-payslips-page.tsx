import type { ColumnDef } from "@tanstack/react-table";
import { Download, FileText } from "lucide-react";
import { useMemo, useState } from "react";
import { DataTable } from "@/shared/components/data-table";
import { Page } from "@/shared/components/page";
import { EmptyState } from "@/shared/components/states";
import { Button } from "@/shared/components/ui/button";
import type { ExcelColumn } from "@/shared/utils/excel";
import { formatRupees } from "@/shared/utils/format";
import { formatPeriod } from "@/shared/utils/period";
import { PayslipSheet } from "../components/payslip-sheet";
import { useDownloadPayslips, useMyPayslips } from "../hooks/use-payroll";
import type { OwnPayslip } from "../schemas/payroll.schemas";

const EXCEL_COLUMNS: ExcelColumn<OwnPayslip>[] = [
  { header: "Month", value: (p) => formatPeriod(p.run.period), width: 20 },
  { header: "Gross pay (₹)", value: (p) => p.line.grossSalaryRupees, type: "rupees" },
  { header: "Deductions (₹)", value: (p) => p.line.deductionsRupees, type: "rupees" },
  { header: "Net pay (₹)", value: (p) => p.line.netSalaryRupees, type: "rupees" },
];

export default function MyPayslipsPage() {
  const { data, error, refetch } = useMyPayslips();
  const { mutate: download } = useDownloadPayslips();
  const [open, setOpen] = useState<OwnPayslip | null>(null);

  const columns = useMemo<ColumnDef<OwnPayslip>[]>(
    () => [
      {
        id: "month",
        accessorFn: (p) => p.run.period,
        header: "Month",
        cell: ({ row }) => <span className="font-medium">{formatPeriod(row.original.run.period)}</span>,
      },
      { id: "gross", accessorFn: (p) => p.line.grossSalaryRupees, header: "Gross pay", meta: { numeric: true }, cell: (c) => formatRupees(c.getValue<number>()) },
      { id: "deductions", accessorFn: (p) => p.line.deductionsRupees, header: "Deductions", meta: { numeric: true }, cell: (c) => formatRupees(c.getValue<number>()) },
      {
        id: "net",
        accessorFn: (p) => p.line.netSalaryRupees,
        header: "Net pay",
        meta: { numeric: true },
        cell: (c) => <span className="font-semibold">{formatRupees(c.getValue<number>())}</span>,
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        meta: { className: "w-12" },
        cell: ({ row: { original } }) => (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Download payslip for ${formatPeriod(original.run.period)}`}
            onClick={() => download({ run: original.run, lines: [original.line] })}
          >
            <Download />
          </Button>
        ),
      },
    ],
    [download],
  );

  return (
    <Page title="My payslips" description="Choose a month to see how your pay was worked out.">
      <DataTable
        label="My payslips"
        columns={columns}
        data={data}
        error={error}
        onRetry={refetch}
        getRowId={(p) => p.run.id}
        onRowClick={setOpen}
        excel={{ fileName: "My payslips", columns: EXCEL_COLUMNS }}
        empty={<EmptyState icon={FileText} title="No payslips yet" description="Each one appears here once your company has finished that month's payroll." />}
      />
      {open && <PayslipSheet run={open.run} line={open.line} onClose={() => setOpen(null)} />}
    </Page>
  );
}
