import type { ColumnDef } from "@tanstack/react-table";
import { useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import type { ExcelColumn } from "@/shared/utils/excel";
import { ConfirmDialog } from "./confirm-dialog";
import { DataTable } from "./data-table";
import { EditMenu } from "./edit-menu";
import { FilterSelect } from "./filter-select";
import { SearchInput } from "./search-input";
import { EmptyState } from "./states";

export interface RecordFilter<T> {
  /** Its name in the page address, so other pages can link to a filtered list. */
  param: string;
  label: string;
  allLabel: string;
  options: readonly { value: string; label: string }[];
  matches: (row: T, value: string) => boolean;
}

export interface RecordListProps<T> {
  title: string;
  /** One record, in the middle of a sentence. */
  noun: string;
  emptyHint: string;
  query: { data: T[] | undefined; error: unknown; refetch: () => void };
  // Columns of one table hold different value types.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  columns: ColumnDef<T, any>[];
  excelColumns: ExcelColumn<T>[];
  /** Everything the search box looks through. */
  searchText: (row: T) => (string | null | undefined)[];
  filters?: RecordFilter<T>[];
  /** Without it, the list is only for looking. */
  canManage: boolean;
  /** Records nobody can change. */
  isFixed?: (row: T) => boolean;
  /** Why a record can't be deleted yet, such as "has projects". */
  inUse?: (row: T) => string | null;
  remove: { mutate: (row: T, options: { onSuccess: () => void }) => void; isPending: boolean };
  deleteNote: string;
  /** The form. No record means adding a new one. */
  renderForm: (record: T | undefined, onClose: () => void) => ReactNode;
  /** The page's Add button opens the empty form with this. */
  adding: boolean;
  onAddingEnd: () => void;
}

const NO_FILTERS: never[] = [];

/** A company's own list: search, filter, sort, export, add, edit and delete. */
export function RecordList<T extends { id: string; name: string }>({
  title, noun, emptyHint, query, columns, excelColumns, searchText, filters = NO_FILTERS,
  canManage, isFixed, inUse, remove, deleteNote, renderForm, adding, onAddingEnd,
}: RecordListProps<T>) {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<T | null>(null);
  const [deleting, setDeleting] = useState<T | null>(null);

  const needle = search.trim().toLowerCase();
  const active = filters.filter((f) => params.get(f.param));
  const rows = query.data?.filter(
    (row) =>
      active.every((f) => f.matches(row, params.get(f.param)!)) &&
      (!needle || searchText(row).some((value) => value?.toLowerCase().includes(needle))),
  );

  const allColumns = useMemo<typeof columns>(
    () =>
      !canManage
        ? columns
        : [
            ...columns,
            {
              id: "actions",
              header: () => <span className="sr-only">Actions</span>,
              meta: { className: "w-12" },
              cell: ({ row: { original } }) =>
                !isFixed?.(original) && (
                  <EditMenu
                    name={original.name}
                    inUse={inUse?.(original)}
                    onEdit={() => setEditing(original)}
                    onDelete={() => setDeleting(original)}
                  />
                ),
            },
          ],
    [columns, canManage, isFixed, inUse],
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
    <>
      <DataTable
        label={title}
        columns={allColumns}
        data={rows}
        error={query.error}
        onRetry={query.refetch}
        getRowId={(row) => row.id}
        onRowClick={canManage ? (row) => !isFixed?.(row) && setEditing(row) : undefined}
        excel={{ fileName: title, columns: excelColumns }}
        toolbar={
          <>
            <SearchInput value={search} onChange={setSearch} placeholder={`Search ${noun}s`} />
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
            <EmptyState title={`No ${noun}s yet`} description={emptyHint} />
          )
        }
      />
      {adding && renderForm(undefined, onAddingEnd)}
      {editing && renderForm(editing, () => setEditing(null))}
      {deleting && (
        <ConfirmDialog
          title={`Delete ${deleting.name}?`}
          description={deleteNote}
          confirmLabel={`Delete ${noun}`}
          loading={remove.isPending}
          onClose={() => setDeleting(null)}
          onConfirm={() => remove.mutate(deleting, { onSuccess: () => setDeleting(null) })}
        />
      )}
    </>
  );
}
