import type { ColumnDef } from "@tanstack/react-table";
import { useMemo, useState } from "react";
import { DepartmentFilter } from "@/features/departments";
import { DataTable } from "@/shared/components/data-table";
import { Person } from "@/shared/components/person";
import { SearchInput } from "@/shared/components/search-input";
import { EmptyState } from "@/shared/components/states";
import { StatusBadge } from "@/shared/components/status-badge";
import type { ExcelColumn } from "@/shared/utils/excel";
import { formatDate, todayIso } from "@/shared/utils/format";
import { useSalaryAssignments } from "../hooks/use-salary";
import type { SalaryAssignment } from "../schemas/salary.schemas";
import { describeSalary } from "../service/salary.service";

const STATUS_TONES = { Current: "success", Ended: "secondary", Upcoming: "info" } as const;

function assignmentStatus({ effectiveFrom, effectiveTo }: SalaryAssignment): keyof typeof STATUS_TONES {
  const today = todayIso();
  if (effectiveTo && effectiveTo < today) return "Ended";
  return effectiveFrom > today ? "Upcoming" : "Current";
}

// The columns hold text and numbers.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const columns: ColumnDef<SalaryAssignment, any>[] = [
  {
    accessorKey: "employeeName",
    header: "Employee",
    cell: ({ row }) => <Person name={row.original.employeeName} detail={row.original.employeeCode} />,
  },
  { id: "department", accessorFn: (a) => a.department ?? undefined, sortUndefined: "last", sortDescFirst: false, header: "Department", cell: (c) => c.getValue() || "—" },
  { accessorKey: "structureName", header: "Paid by" },
  {
    id: "salary",
    // Yearly for everyone, so sorting compares like with like.
    accessorFn: (a) => (a.monthlyBasicRupees !== null ? a.monthlyBasicRupees * 12 : a.annualCtcRupees),
    header: "Salary",
    meta: { numeric: true },
    cell: ({ row }) => describeSalary(row.original),
  },
  { accessorKey: "effectiveFrom", header: "From", cell: (c) => formatDate(c.getValue()) },
  { id: "effectiveTo", accessorFn: (a) => a.effectiveTo ?? undefined, sortUndefined: "last", sortDescFirst: false, header: "To", cell: (c) => formatDate(c.getValue()) },
  {
    id: "status",
    accessorFn: assignmentStatus,
    header: "Status",
    cell: ({ row }) => {
      const status = assignmentStatus(row.original);
      return <StatusBadge tone={STATUS_TONES[status]}>{status}</StatusBadge>;
    },
  },
];

const EXCEL_COLUMNS: ExcelColumn<SalaryAssignment>[] = [
  { header: "Employee code", value: (a) => a.employeeCode },
  { header: "Name", value: (a) => a.employeeName, width: 26 },
  { header: "Department", value: (a) => a.department },
  { header: "Paid by", value: (a) => a.structureName, width: 22 },
  { header: "Yearly CTC (₹)", value: (a) => a.annualCtcRupees || null, type: "rupees", width: 18 },
  { header: "Monthly Basic, if Basic only (₹)", value: (a) => a.monthlyBasicRupees, type: "rupees" },
  { header: "From", value: (a) => a.effectiveFrom, type: "date" },
  { header: "To", value: (a) => a.effectiveTo, type: "date" },
  { header: "Status", value: assignmentStatus },
];

/** Every salary given so far. With an employee ID, only that person's history. */
export function AssignmentsTable({ employeeId }: { employeeId?: string }) {
  const { data, error, refetch } = useSalaryAssignments();
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("");

  const rows = useMemo(() => {
    const text = search.trim().toLowerCase();
    return data?.filter(
      (a) =>
        (!employeeId || a.employeeId === employeeId) &&
        (!department || a.department === department) &&
        (!text || `${a.employeeName} ${a.employeeCode} ${a.structureName}`.toLowerCase().includes(text)),
    );
  }, [data, search, department, employeeId]);

  return (
    <DataTable
      label="Salary assignments"
      columns={employeeId ? columns.slice(2) : columns}
      data={rows}
      error={error}
      onRetry={refetch}
      getRowId={(row) => row.id}
      excel={{ fileName: employeeId ? `Salary history ${rows?.[0]?.employeeCode ?? ""}` : "Assigned salaries", columns: EXCEL_COLUMNS }}
      toolbar={
        employeeId ? (
          <h2 className="px-1 text-[15px] font-semibold">Salary history</h2>
        ) : (
          <>
            <SearchInput value={search} onChange={setSearch} placeholder="Search employee or structure" />
            <DepartmentFilter value={department} onChange={setDepartment} />
          </>
        )
      }
      empty={
        search || department ? (
          <EmptyState title="No matches" description="Try another name, code, structure or department." />
        ) : (
          <EmptyState
            title="No salary assigned"
            description="Set a salary, so payroll knows what to pay."
          />
        )
      }
    />
  );
}
