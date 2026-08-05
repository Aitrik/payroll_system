"use client";

import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { flexRender } from "@tanstack/react-table";
import { useTable } from "@refinedev/react-table";
import type { HttpError } from "@refinedev/core";
import type { CrudFilter } from "@refinedev/core";
import { DataTablePagination } from "@/components/refine-ui/data-table/data-table-pagination";
import { PageHeader } from "@/components/refine-ui/pages/list-page";
import { SearchInput } from "@/components/refine-ui/ui/search-input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Loader2, Plus, Eye, Pencil } from "lucide-react";
import { AddEmployeeForm } from "@/components/refine-ui/form/add-employee-form";

type EmployeeRecord = {
  id: string;
  employeeCode: string;
  name: string;
  department?: string;
  designation?: string;
  employmentType: string;
  dateOfJoining?: string;
  status: string;
};

const EMPLOYMENT_TYPE_LABELS: Record<string, string> = {
  full_time: "Full Time",
  part_time: "Part Time",
  contract: "Contract",
  intern: "Intern",
};

const STATUS_COLORS: Record<string, string> = {
  active: "bg-emerald-100 text-emerald-700",
  probation: "bg-amber-100 text-amber-700",
  on_leave: "bg-blue-100 text-blue-700",
  terminated: "bg-rose-100 text-rose-700",
};

const formatDate = (val?: string) =>
  val ? new Date(val).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";

const filterField = (filters: CrudFilter[] | undefined, field: string) =>
  (filters?.find((f) => (f as any).field === field) as any)?.value ?? "";

const EmployeePage = () => {
  const [isAddOpen, setIsAddOpen] = useState(false);

  const columns = useMemo<ColumnDef<EmployeeRecord>[]>(
    () => [
      {
        id: "employeeCode",
        accessorKey: "employeeCode",
        header: () => <span>Emp Code</span>,
        cell: (info) => (
          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
            {String(info.getValue() ?? "—")}
          </span>
        ),
      },
      {
        id: "name",
        accessorKey: "name",
        header: () => <span>Name</span>,
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-slate-900">{String(info.getValue() ?? "—")}</p>
              {row.designation && (
                <p className="text-xs text-slate-400">{row.designation}</p>
              )}
            </div>
          );
        },
      },
      {
        id: "department",
        accessorKey: "department",
        header: () => <span>Department</span>,
        cell: (info) => <span className="text-sm text-slate-600">{String(info.getValue() ?? "—")}</span>,
      },
      {
        id: "employmentType",
        accessorKey: "employmentType",
        header: () => <span>Type</span>,
        cell: (info) => {
          const val = String(info.getValue() ?? "");
          return (
            <Badge variant="outline" className="text-xs">
              {EMPLOYMENT_TYPE_LABELS[val] ?? val}
            </Badge>
          );
        },
      },
      {
        id: "dateOfJoining",
        accessorKey: "dateOfJoining",
        header: () => <span>Joined</span>,
        cell: (info) => (
          <span className="text-sm text-slate-500">
            {formatDate(info.getValue() as string | undefined)}
          </span>
        ),
      },
      {
        id: "status",
        accessorKey: "status",
        header: () => <span>Status</span>,
        cell: (info) => {
          const val = String(info.getValue() ?? "");
          return (
            <span
              className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize tracking-wide ${STATUS_COLORS[val] ?? "bg-slate-100 text-slate-600"}`}
            >
              {val.replace("_", " ")}
            </span>
          );
        },
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        enableSorting: false,
        cell: () => (
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="icon" className="text-slate-500 hover:text-slate-900">
              <Eye className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" className="text-emerald-600 hover:bg-emerald-100">
              <Pencil className="h-4 w-4" />
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  const table = useTable<EmployeeRecord, HttpError>({
    refineCoreProps: {
      resource: "employees",
      sorters: { initial: [{ field: "employeeCode", order: "asc" }] },
      filters: { defaultBehavior: "replace" },
      syncWithLocation: true,
    },
    columns,
  });

  const isLoading = table.refineCore.tableQuery.isLoading;
  const rows = table.reactTable.getRowModel().rows;
  const headerGroups = table.reactTable.getHeaderGroups();
  const colCount = table.reactTable.getAllLeafColumns().length;

  const searchValue = filterField(table.refineCore.filters, "search");

  const updateSearch = (value: string) => {
    const next = (table.refineCore.filters ?? []).filter((f) => (f as any).field !== "search");
    if (value.trim()) next.push({ field: "search", operator: "contains", value });
    table.refineCore.setFilters(next);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Employees"
        description="Manage your company's employee master records."
        actions={
          <Sheet open={isAddOpen} onOpenChange={setIsAddOpen}>
            <SheetTrigger asChild>
              <Button size="sm" className="bg-primary text-white shadow-lg shadow-sky-500/20">
                <Plus className="h-4 w-4" />
                Add employee
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-full sm:max-w-xl md:max-w-2xl p-0 overflow-y-auto">
              <AddEmployeeForm
                onCreated={() => {
                  table.refineCore.tableQuery?.refetch?.();
                  setIsAddOpen(false);
                }}
              />
            </SheetContent>
          </Sheet>
        }
      />

      <Card className="overflow-hidden rounded-2xl border border-slate-200 shadow-sm">
        {/* search bar */}
        <div className="border-b border-slate-100 px-5 py-4">
          <SearchInput
            placeholder="Search by name, code, department…"
            value={searchValue}
            onChange={(e) => updateSearch(e.target.value)}
          />
        </div>

        {/* table */}
        <div className="w-full overflow-x-auto">
          <Table>
            <TableHeader>
              {headerGroups.map((hg) => (
                <TableRow key={hg.id} className="bg-slate-50 hover:bg-slate-50">
                  {hg.headers.map((header) => (
                    <TableHead
                      key={header.id}
                      className="text-xs font-semibold uppercase tracking-wider text-slate-500"
                    >
                      {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={colCount} className="py-20">
                    <div className="flex items-center justify-center gap-2 text-sm text-slate-400">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Loading employees…
                    </div>
                  </TableCell>
                </TableRow>
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={colCount} className="py-20 text-center text-sm text-slate-500">
                    No employees found.
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow key={row.original?.id ?? row.id} className="hover:bg-slate-50/70 transition-colors">
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* pagination */}
        {!isLoading && rows.length > 0 && (
          <div className="border-t border-slate-100 bg-slate-50 px-5 py-3">
            <DataTablePagination
              currentPage={table.refineCore.currentPage}
              pageCount={table.refineCore.pageCount}
              setCurrentPage={table.refineCore.setCurrentPage}
              pageSize={table.refineCore.pageSize}
              setPageSize={table.refineCore.setPageSize}
              total={table.refineCore.tableQuery.data?.total}
            />
          </div>
        )}
      </Card>
    </div>
  );
};

export default EmployeePage;
