import type { ColumnDef, RowSelectionState } from "@tanstack/react-table";
import { Download, Eye } from "lucide-react";
import { useMemo, useState } from "react";
import { DataTable } from "@/shared/components/data-table";
import { FilterSelect } from "@/shared/components/filter-select";
import { Person } from "@/shared/components/person";
import { SearchInput } from "@/shared/components/search-input";
import { EmptyState } from "@/shared/components/states";
import { StatusBadge } from "@/shared/components/status-badge";
import { Button } from "@/shared/components/ui/button";
import { formatRupees } from "@/shared/utils/format";
import { useDownloadPayslips } from "../hooks/use-payroll";
import type { PayrollLine, PayrollRunDetail } from "../schemas/payroll.schemas";
import { lineIssue, paidDaysText, runExcelColumns } from "../service/payroll.service";
import { PayslipSheet } from "./payslip-sheet";

interface PayrollLinesTableProps {
  run: PayrollRunDetail | undefined;
  error: unknown;
  onRetry: () => void;
}

/** Give this a `key` of the run ID, so filters and ticks start fresh for each month. */
export function PayrollLinesTable({ run, error, onRetry }: PayrollLinesTableProps) {
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("");
  const [selected, setSelected] = useState<RowSelectionState>({});
  const [open, setOpen] = useState<PayrollLine | null>(null);
  const download = useDownloadPayslips();

  const departments = useMemo(
    () => [...new Set(run?.lines.map((l) => l.department).filter((d) => d !== null))].sort().map((d) => ({ value: d, label: d })),
    [run],
  );
  const lines = useMemo(() => {
    const text = search.trim().toLowerCase();
    return run?.lines.filter(
      (l) =>
        (!department || l.department === department) &&
        (!text || `${l.employeeName} ${l.employeeCode}`.toLowerCase().includes(text)),
    );
  }, [run, search, department]);
  // Only rows still on screen, so a filter never hides what will be downloaded.
  const chosen = lines?.filter((line) => selected[line.id]) ?? [];

  const excel = { fileName: `Payroll ${run?.period ?? ""}`, columns: run ? runExcelColumns(run) : [] };

  const columns = useMemo<ColumnDef<PayrollLine>[]>(
    () => [
      {
        accessorKey: "employeeName",
        header: "Employee",
        cell: ({ row }) => <Person name={row.original.employeeName} detail={row.original.employeeCode} />,
      },
      { id: "department", accessorFn: (l) => l.department ?? undefined, sortUndefined: "last", sortDescFirst: false, header: "Department", cell: ({ row }) => row.original.department || "—" },
      {
        id: "check",
        accessorFn: (l) => lineIssue(l)?.label ?? "OK",
        header: "Check",
        cell: ({ row }) => {
          const issue = lineIssue(row.original);
          return issue ? <StatusBadge tone={issue.tone}>{issue.label}</StatusBadge> : <StatusBadge tone="success">OK</StatusBadge>;
        },
      },
      {
        id: "paidDays",
        accessorFn: (l) => l.paidDays ?? undefined,
        sortUndefined: "last",
        header: "Paid days",
        meta: { numeric: true },
        cell: ({ row }) => paidDaysText(row.original) ?? "—",
      },
      {
        accessorKey: "grossSalaryRupees",
        header: "Gross pay",
        meta: { numeric: true },
        cell: ({ row }) => formatRupees(row.original.grossSalaryRupees),
      },
      {
        accessorKey: "deductionsRupees",
        header: "Deductions",
        meta: { numeric: true },
        cell: ({ row }) =>
          row.original.deductionsRupees > 0 ? (
            <span className="text-destructive">−{formatRupees(row.original.deductionsRupees)}</span>
          ) : (
            formatRupees(0)
          ),
      },
      {
        accessorKey: "netSalaryRupees",
        header: "Net pay",
        meta: { numeric: true },
        cell: ({ row }) => <span className="font-semibold">{formatRupees(row.original.netSalaryRupees)}</span>,
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        enableSorting: false,
        meta: { className: "w-12" },
        cell: ({ row }) => (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`View payslip of ${row.original.employeeName}`}
            onClick={() => setOpen(row.original)}
          >
            <Eye />
          </Button>
        ),
      },
    ],
    [],
  );

  return (
    <>
      <DataTable
        label="Payslips"
        columns={columns}
        data={lines}
        error={error}
        onRetry={onRetry}
        getRowId={(row) => row.id}
        onRowClick={setOpen}
        selection={{ value: selected, onChange: setSelected }}
        excel={excel}
        toolbar={
          <>
            <SearchInput value={search} onChange={setSearch} placeholder="Search name or code" />
            {departments.length > 1 && (
              <FilterSelect
                label="Department"
                allLabel="All departments"
                value={department}
                onChange={setDepartment}
                options={departments}
              />
            )}
            {run && lines && lines.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                loading={download.isPending}
                onClick={() => download.mutate({ run, lines: chosen.length > 0 ? chosen : lines })}
              >
                <Download />
                {chosen.length > 0 ? `Payslips (${chosen.length})` : "All payslips"}
              </Button>
            )}
          </>
        }
        empty={<EmptyState title="No matches" description="Try another name, code or department." />}
      />
      {open && run && <PayslipSheet run={run} line={open} onClose={() => setOpen(null)} />}
    </>
  );
}
