import type { ColumnDef } from "@tanstack/react-table";
import { MoreHorizontal, Plus } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import { ConfirmDialog } from "@/shared/components/confirm-dialog";
import { DataTable } from "@/shared/components/data-table";
import { FilterSelect } from "@/shared/components/filter-select";
import { Page } from "@/shared/components/page";
import { SearchInput } from "@/shared/components/search-input";
import { EmptyState } from "@/shared/components/states";
import { Button } from "@/shared/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/shared/components/ui/dropdown-menu";
import type { ExcelColumn } from "@/shared/utils/excel";
import { useDeleteRecord } from "../hooks/use-business";
import type { ResourceName } from "../queries/business.keys";

interface Filter<T> {
  /** Its name in the page address, so other pages can link to a filtered list. */
  param: string;
  label: string;
  allLabel: string;
  options: readonly { value: string; label: string }[];
  matches: (row: T, value: string) => boolean;
}

interface ResourcePageProps<T> {
  resource: ResourceName;
  title: string;
  /** One record, in the middle of a sentence. */
  noun: string;
  description: string;
  emptyHint: string;
  query: { data: T[] | undefined; error: unknown; refetch: () => void };
  // Columns of one table hold different value types.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  columns: ColumnDef<T, any>[];
  excelColumns: ExcelColumn<T>[];
  /** Everything the search box looks through. */
  searchText: (row: T) => (string | null | undefined)[];
  filters: Filter<T>[];
  /** Why a record can't be deleted yet, such as "has projects". */
  inUse?: (row: T) => string | null;
  /** The form. No record means adding a new one. */
  renderForm: (record: T | undefined, onClose: () => void) => ReactNode;
}

/** The list page shared by clients, projects, domains and VMs: search, filter, sort, export, add, edit and delete. */
export function ResourcePage<T extends { id: string; name: string }>({
  resource,
  title,
  noun,
  description,
  emptyHint,
  query,
  columns,
  excelColumns,
  searchText,
  filters,
  inUse,
  renderForm,
}: ResourcePageProps<T>) {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<T | "new" | null>(null);
  const [deleting, setDeleting] = useState<T | null>(null);
  const remove = useDeleteRecord(resource);

  const plural = `${noun}s`;
  const needle = search.trim().toLowerCase();
  const active = filters.filter((f) => params.get(f.param));
  const rows = query.data?.filter(
    (row) =>
      active.every((f) => f.matches(row, params.get(f.param)!)) &&
      (!needle || searchText(row).some((value) => value?.toLowerCase().includes(needle))),
  );

  const allColumns = useMemo<typeof columns>(
    () => [
      ...columns,
      {
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        meta: { className: "w-12" },
        cell: ({ row: { original } }) => {
          const reason = inUse?.(original);
          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${original.name}`}>
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setEditing(original)}>Edit</DropdownMenuItem>
                <DropdownMenuItem disabled={!!reason} onSelect={() => setDeleting(original)}>
                  {reason ? `Delete (${reason})` : "Delete"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          );
        },
      },
    ],
    [columns, inUse],
  );

  const setFilter = (param: string, value: string) =>
    setParams(
      (previous) => {
        if (value) previous.set(param, value);
        else previous.delete(param);
        return previous;
      },
      { replace: true },
    );

  return (
    <Page
      title={title}
      description={description}
      actions={
        <Button size="sm" onClick={() => setEditing("new")}>
          <Plus />
          Add {noun}
        </Button>
      }
    >
      <DataTable
        label={title}
        columns={allColumns}
        data={rows}
        error={query.error}
        onRetry={query.refetch}
        getRowId={(row) => row.id}
        onRowClick={setEditing}
        excel={{ fileName: title, columns: excelColumns }}
        toolbar={
          <>
            <SearchInput value={search} onChange={setSearch} placeholder={`Search ${plural}`} />
            {filters.map((f) => (
              <FilterSelect
                key={f.param}
                label={f.label}
                allLabel={f.allLabel}
                value={params.get(f.param) ?? ""}
                onChange={(value) => setFilter(f.param, value)}
                options={f.options}
              />
            ))}
          </>
        }
        empty={
          needle || active.length > 0 ? (
            <EmptyState title="No matches" description="Try another search or filter." />
          ) : (
            <EmptyState title={`No ${plural} yet`} description={emptyHint} />
          )
        }
      />
      {editing && renderForm(editing === "new" ? undefined : editing, () => setEditing(null))}
      {deleting && (
        <ConfirmDialog
          title={`Delete ${deleting.name}?`}
          description="This can't be undone. It only removes the record here, nothing outside this app."
          confirmLabel={`Delete ${noun}`}
          loading={remove.isPending}
          onClose={() => setDeleting(null)}
          onConfirm={() => remove.mutate(deleting, { onSuccess: () => setDeleting(null) })}
        />
      )}
    </Page>
  );
}
