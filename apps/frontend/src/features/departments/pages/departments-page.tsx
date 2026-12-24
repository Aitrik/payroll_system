import type { ColumnDef } from "@tanstack/react-table";
import { MoreHorizontal, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { ROUTES } from "@/config/routes";
import { ConfirmDialog } from "@/shared/components/confirm-dialog";
import { DataTable } from "@/shared/components/data-table";
import { Page } from "@/shared/components/page";
import { SearchInput } from "@/shared/components/search-input";
import { EmptyState } from "@/shared/components/states";
import { Button } from "@/shared/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/shared/components/ui/dropdown-menu";
import type { ExcelColumn } from "@/shared/utils/excel";
import { DepartmentDialog } from "../components/department-dialog";
import { useDeleteDepartment, useDepartments } from "../hooks/use-departments";
import type { Department } from "../schemas/department.schemas";

const EXCEL_COLUMNS: ExcelColumn<Department>[] = [
  { header: "Department", value: (d) => d.name },
  { header: "Employees", value: (d) => d.employeeCount },
];

export default function DepartmentsPage() {
  const { data, error, refetch } = useDepartments();
  const remove = useDeleteDepartment();
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<Department | null>(null);
  const [deleting, setDeleting] = useState<Department | null>(null);

  const rows = useMemo(() => data?.filter((d) => d.name.toLowerCase().includes(search.trim().toLowerCase())), [data, search]);
  // The columns hold text and numbers.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const columns = useMemo<ColumnDef<Department, any>[]>(
    () => [
      { accessorKey: "name", header: "Department", cell: (c) => <span className="font-medium">{c.getValue()}</span> },
      {
        accessorKey: "employeeCount",
        header: "Employees",
        cell: ({ row }) =>
          row.original.employeeCount > 0 ? (
            <Link
              to={`${ROUTES.employees}?department=${encodeURIComponent(row.original.name)}`}
              aria-label={`${row.original.employeeCount} employees in ${row.original.name}`}
              className="focus-visible:ring-ring rounded underline underline-offset-3 outline-none focus-visible:ring-2"
            >
              {row.original.employeeCount}
            </Link>
          ) : (
            "0"
          ),
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        meta: { className: "w-12" },
        cell: ({ row }) => (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${row.original.name}`}>
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setRenaming(row.original)}>Rename</DropdownMenuItem>
              <DropdownMenuItem disabled={row.original.employeeCount > 0} onSelect={() => setDeleting(row.original)}>
                {row.original.employeeCount > 0 ? "Delete (has employees)" : "Delete"}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ),
      },
    ],
    [],
  );

  return (
    <Page
      title="Departments"
      description="Used for employees, payroll and filters across the app."
      actions={
        <Button size="sm" onClick={() => setAdding(true)}>
          <Plus />
          Add department
        </Button>
      }
    >
      <DataTable
        label="Departments"
        columns={columns}
        data={rows}
        error={error}
        onRetry={refetch}
        getRowId={(row) => row.id}
        excel={{ fileName: "Departments", columns: EXCEL_COLUMNS }}
        toolbar={<SearchInput value={search} onChange={setSearch} placeholder="Search departments" />}
        empty={
          search ? (
            <EmptyState title="No matches" description="Try another name." />
          ) : (
            <EmptyState title="No departments yet" description="Add your first one, then choose it for employees." />
          )
        }
      />
      {adding && <DepartmentDialog onClose={() => setAdding(false)} />}
      {renaming && <DepartmentDialog department={renaming} onClose={() => setRenaming(null)} />}
      {deleting && (
        <ConfirmDialog
          title={`Delete ${deleting.name}?`}
          description="No employees are in it. Payslips already generated keep its name."
          confirmLabel="Delete department"
          loading={remove.isPending}
          onClose={() => setDeleting(null)}
          onConfirm={() => remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
        />
      )}
    </Page>
  );
}
