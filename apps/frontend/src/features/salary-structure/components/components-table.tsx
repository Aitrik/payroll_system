import type { ColumnDef } from "@tanstack/react-table";
import { useMemo } from "react";
import { useCan } from "@/features/auth";
import { DataTable } from "@/shared/components/data-table";
import { EditMenu } from "@/shared/components/edit-menu";
import { EmptyState } from "@/shared/components/states";
import { StatusBadge } from "@/shared/components/status-badge";
import type { ExcelColumn } from "@/shared/utils/excel";
import { CALCULATION_LABELS } from "../constants/calculation-types";
import { useSalaryComponents } from "../hooks/use-salary";
import type { SalaryComponent } from "../schemas/salary.schemas";
import { compareValues, describeValue } from "../service/salary.service";

const EXCEL_COLUMNS: ExcelColumn<SalaryComponent>[] = [
  { header: "Component", value: (c) => c.name, width: 24 },
  { header: "Code", value: (c) => c.code },
  { header: "Type", value: (c) => (c.type === "earning" ? "Earning" : "Deduction") },
  { header: "Calculated as", value: (c) => CALCULATION_LABELS[c.calculationType], width: 24 },
  { header: "Default value", value: (c) => describeValue(c) },
];

interface ComponentsTableProps {
  onEdit: (component: SalaryComponent) => void;
  onDelete: (component: SalaryComponent) => void;
}

export function ComponentsTable({ onEdit, onDelete }: ComponentsTableProps) {
  const { data, error, refetch } = useSalaryComponents();
  const canManage = useCan()("salaries.manage");
  const columns = useMemo<ColumnDef<SalaryComponent, string>[]>(
    () => [
      { accessorKey: "name", header: "Component", cell: (c) => <span className="font-medium">{c.getValue()}</span> },
      { accessorKey: "code", header: "Code" },
      {
        accessorKey: "type",
        header: "Type",
        cell: ({ row }) => (
          <StatusBadge tone={row.original.type === "earning" ? "success" : "danger"}>
            {row.original.type === "earning" ? "Earning" : "Deduction"}
          </StatusBadge>
        ),
      },
      { id: "calculation", header: "Calculated as", accessorFn: (c) => CALCULATION_LABELS[c.calculationType] },
      {
        id: "value",
        header: "Default value",
        accessorFn: (c) => describeValue(c),
        sortingFn: (a, b) => compareValues(a.original, b.original),
        sortDescFirst: false,
        meta: { numeric: true },
      },
      ...(!canManage ? [] : [{
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        meta: { className: "w-12" },
        cell: ({ row }) => (
          <EditMenu
            name={row.original.name}
            inUse={row.original.structureCount ? "used in a structure" : undefined}
            onEdit={() => onEdit(row.original)}
            onDelete={() => onDelete(row.original)}
          />
        ),
      } satisfies ColumnDef<SalaryComponent, string>]),
    ],
    [canManage, onEdit, onDelete],
  );
  return (
    <DataTable
      label="Salary components"
      columns={columns}
      data={data}
      error={error}
      onRetry={refetch}
      getRowId={(row) => row.id}
      onRowClick={canManage ? onEdit : undefined}
      excel={{ fileName: "Salary components", columns: EXCEL_COLUMNS }}
      empty={
        <EmptyState
          title="No components yet"
          description="Start with Basic (code BASIC, 50% of CTC), then add HRA, a balance allowance and PF."
        />
      }
    />
  );
}
