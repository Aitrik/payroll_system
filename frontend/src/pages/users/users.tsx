
"use client";

import { useMemo, useState } from "react";
import type { CellContext, Column, ColumnDef } from "@tanstack/react-table";
import { useTable } from "@refinedev/react-table";
import { useTranslate, type CrudFilter, type HttpError } from "@refinedev/core";
import { DataTable } from "@/components/refine-ui/data-table/data-table";
import { DataTableFilterDropdownText } from "@/components/refine-ui/data-table/data-table-filter";
import { PageHeader } from "@/components/refine-ui/pages/list-page";
import { SearchInput } from "@/components/refine-ui/ui/search-input";
import { StatusBadge } from "@/components/refine-ui/ui/status-badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogTrigger, DialogContent } from "@/components/ui/dialog";
import { AddUserForm } from "@/components/refine-ui/form/add-user-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Eye, Plus, Pencil, Sparkles, Trash2 } from "lucide-react";
import type { UserRecord } from "@/types/user";
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetClose,
} from "@/components/ui/sheet";

const formatDate = (value?: string) => {
  if (!value) return "—";

  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

const filterField = (filters: CrudFilter[] | undefined, field: string) =>
  filters?.find((filter) => (filter as any).field === field) as {
    value?: string;
  } | undefined;

const UsersPage = () => {
  const t = useTranslate();
  const [isAddUserOpen, setIsAddUserOpen] = useState(false);

  const columns = useMemo<ColumnDef<UserRecord>[]>(
    () => [
      {
        id: "name",
        accessorKey: "name",
        header: () => <span>Name</span>,
        cell: (info) => {
          const value = info.getValue();
          const email = info.row.original.email ?? "";
          const displayName = value ? String(value) : email.split("@")[0].replace(/[._]/g, " ");
          return (
            <div className="space-y-0.5">
              <p className="font-semibold text-foreground capitalize">{displayName || "—"}</p>
            </div>
          );
        },
        meta: {
          filterOperator: "contains",
        },
      },
      {
        id: "email",
        accessorKey: "email",
        header: () => <span>Email</span>,
        cell: (info) => {
          const value = info.getValue();
          return <p className="truncate text-sm text-slate-600">{String(value ?? "—")}</p>;
        },
        meta: {
          filterOperator: "contains",
        },
      },
      {
        id: "role",
        accessorKey: "role",
        header: () => <span>Role</span>,
        cell: (info) => {
          const value = info.getValue();
          const role = value ? String(value) : "User";
          return (
            <span className="inline-flex rounded-full bg-violet-100 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-violet-700">
              {role}
            </span>
          );
        },
        meta: {
          filterOperator: "contains",
        },
      },
      {
        id: "status",
        accessorKey: "status",
        header: () => <span>Status</span>,
        cell: (info) => <StatusBadge status={String(info.getValue() ?? "Unknown")} />,
        meta: {
          filterOperator: "eq",
        },
      },
      {
        id: "created_at",
        accessorKey: "created_at",
        header: () => <span>Added</span>,
        cell: (info) => {
          const value = info.getValue();
          return <span className="text-sm text-muted-foreground">{formatDate(value as string | undefined)}</span>;
        },
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: () => (
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="icon" className="text-slate-500 hover:text-slate-900">
              <Eye className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" className="text-emerald-600 hover:bg-emerald-100">
              <Pencil className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" className="text-rose-600 hover:bg-rose-100">
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ),
        enableSorting: false,
      },
    ],
    []
  );

  const table = useTable<UserRecord, HttpError, UserRecord>({
    refineCoreProps: {
      resource: "users",
      sorters: {
        initial: [
          {
            field: "name",
            order: "asc",
          },
        ],
      },
      filters: {
        defaultBehavior: "replace",
      },
      syncWithLocation: true,
    },
    columns,
  });

  const nameValue = filterField(table.refineCore.filters, "name")?.value ?? "";
  const emailColumn = useMemo(
    () => table.reactTable.getAllColumns().find((column) => column.id === "email") as Column<UserRecord> | undefined,
    [table.reactTable]
  );

  const roleColumn = useMemo(
    () => table.reactTable.getAllColumns().find((column) => column.id === "role") as Column<UserRecord> | undefined,
    [table.reactTable]
  );

  const totalUsers = table.refineCore.tableQuery.data?.total ?? 0;
  const currentUsers = table.reactTable.getRowModel().rows.length;

  const updateNameFilter = (value: string) => {
    const currentFilters = table.refineCore.filters ?? [];
    const nextFilters = currentFilters.filter((filter) => (filter as any).field !== "name");

    if (value.trim().length > 0) {
      nextFilters.push({ field: "name", operator: "contains", value });
    }

    table.refineCore.setFilters(nextFilters);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("pages.users.title", "Users")}
        description={t(
          "pages.users.description",
          "Browse and manage company users with fast filtering, sorting, and bulk actions."
        )}
        actions={
          <Sheet
            open={isAddUserOpen}
            onOpenChange={setIsAddUserOpen}
          >
            <SheetTrigger asChild>
              <Button
                size="sm"
                className="bg-primary text-white shadow-lg shadow-sky-500/20"
              >
                <Plus className="h-4 w-4" />
                {t("pages.users.create", "Add user")}
              </Button>
            </SheetTrigger>

            <SheetContent
              side="right"
              className="w-full sm:max-w-lg md:max-w-xl lg:max-w-2xl p-0"
            >
              <AddUserForm
                onCreated={() => {
                  table.refineCore.tableQuery?.refetch?.();
                  setIsAddUserOpen(false);
                }}
              />
            </SheetContent>
          </Sheet>
        }
      />


      <Card>
        <CardHeader className="flex flex-col md:flex-row gap-3 justify-between items-center">
          <SearchInput
            placeholder={t("pages.users.search", "Search users")}
            value={nameValue}
            onChange={(event) => updateNameFilter(event.target.value)}
            className="flex-1"
          />

          <div className="flex flex-wrap gap-4 items-center">
            {emailColumn ? (
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-[0.08em]">Filter by email</span>
                <DataTableFilterDropdownText<UserRecord>
                  column={emailColumn}
                  table={table.reactTable}
                  placeholder={t("pages.users.filterEmail", "Filter by email")}
                />
              </div>
            ) : null}
            {roleColumn ? (
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-[0.08em]">Filter by role</span>
                <DataTableFilterDropdownText<UserRecord>
                  column={roleColumn}
                  table={table.reactTable}
                  placeholder={t("pages.users.filterRole", "Filter by role")}
                />
              </div>
            ) : null}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg shadow-slate-200/50">
            <DataTable table={table} />
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default UsersPage;

