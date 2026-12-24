import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type RowData,
  type RowSelectionState,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, FileSpreadsheet } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { toApiError } from "@/shared/api";
import { cn } from "@/shared/utils/cn";
import { downloadExcel, type ExcelColumn } from "@/shared/utils/excel";
import { ErrorState } from "./states";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Skeleton } from "./ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";

declare module "@tanstack/react-table" {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData extends RowData, TValue> {
    /** Right-aligned, with digits that line up. Use for money and counts. */
    numeric?: boolean;
    className?: string;
  }
}

// Kept outside the component: new objects on every render would rebuild every cell.
const NO_ROWS: unknown[] = [];

const SELECTION_COLUMN: ColumnDef<unknown> = {
  id: "select",
  enableSorting: false,
  meta: { className: "w-10" },
  header: ({ table }) => (
    <Checkbox
      aria-label="Select all"
      checked={table.getIsAllRowsSelected() || (table.getIsSomeRowsSelected() && "indeterminate")}
      onCheckedChange={(checked) => table.toggleAllRowsSelected(!!checked)}
    />
  ),
  cell: ({ row }) => (
    <Checkbox
      aria-label="Select row"
      checked={row.getIsSelected()}
      onCheckedChange={(checked) => row.toggleSelected(!!checked)}
    />
  ),
};

const PAGE_SIZES = [10, 25, 50, 100];

/** Page and sort order when the backend does the paging. */
export interface ServerTableState {
  page: number;
  pageSize: number;
  sort: { field: string; order: "asc" | "desc" } | null;
}

/** The "Export Excel" button. It exports every matching row in the order shown, or only the ticked ones. */
export interface ExcelExport<T> {
  fileName: string;
  columns: ExcelColumn<T>[];
  /** Needed with `server`: loads all matching rows, not only the page on screen. */
  loadRows?: () => Promise<T[]>;
}

interface DataTableProps<T> {
  /** Describes the table to screen readers. */
  label: string;
  // Columns of one table hold different value types.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  columns: ColumnDef<T, any>[];
  data: T[] | undefined;
  getRowId: (row: T) => string;
  toolbar?: ReactNode;
  excel: ExcelExport<T>;
  empty: ReactNode;
  error?: unknown;
  onRetry?: () => void;
  onRowClick?: (row: T) => void;
  selection?: { value: RowSelectionState; onChange: (value: RowSelectionState) => void };
  /** Leave out when `data` holds every row: the table then sorts and pages by itself. */
  server?: { total: number; state: ServerTableState; onChange: (state: ServerTableState) => void };
}

export function DataTable<T>({
  label,
  columns,
  data,
  getRowId,
  toolbar,
  excel,
  empty,
  error,
  onRetry,
  onRowClick,
  selection,
  server,
}: DataTableProps<T>) {
  const [localSorting, setLocalSorting] = useState<SortingState>([]);
  const [localPage, setLocalPage] = useState({ pageIndex: 0, pageSize: PAGE_SIZES[0] });

  const total = server ? server.total : (data?.length ?? 0);
  const pageSize = server ? server.state.pageSize : localPage.pageSize;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  // Filtering can leave fewer pages than the one being viewed.
  const pageIndex = Math.min(server ? server.state.page - 1 : localPage.pageIndex, pageCount - 1);
  const sorting: SortingState = server
    ? server.state.sort
      ? [{ id: server.state.sort.field, desc: server.state.sort.order === "desc" }]
      : []
    : localSorting;

  const goTo = (next: { pageIndex: number; pageSize: number }) =>
    server
      ? server.onChange({ ...server.state, page: next.pageIndex + 1, pageSize: next.pageSize })
      : setLocalPage(next);

  const selectable = !!selection;
  const allColumns = useMemo(
    () => (selectable ? [SELECTION_COLUMN as ColumnDef<T>, ...columns] : columns),
    [selectable, columns],
  );

  const table = useReactTable({
    data: data ?? (NO_ROWS as T[]),
    columns: allColumns,
    getRowId,
    state: { sorting, pagination: { pageIndex, pageSize }, rowSelection: selection?.value ?? {} },
    onSortingChange: (updater) => {
      const next = typeof updater === "function" ? updater(sorting) : updater;
      if (!server) {
        setLocalSorting(next);
        setLocalPage((page) => ({ ...page, pageIndex: 0 }));
        return;
      }
      const [first] = next;
      server.onChange({ ...server.state, page: 1, sort: first ? { field: first.id, order: first.desc ? "desc" : "asc" } : null });
    },
    onRowSelectionChange: (updater) =>
      selection?.onChange(typeof updater === "function" ? updater(selection.value) : updater),
    enableRowSelection: selectable,
    autoResetPageIndex: false,
    manualPagination: !!server,
    manualSorting: !!server,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const rows = table.getRowModel().rows;
  const sortedRows = table.getSortedRowModel().rows;
  const ticked = sortedRows.filter((row) => row.getIsSelected());
  const rowsToExport = async () => excel.loadRows?.() ?? (ticked.length > 0 ? ticked : sortedRows).map((row) => row.original);
  const columnCount = table.getVisibleLeafColumns().length;

  return (
    <section aria-label={label} className="bg-card min-w-0 overflow-hidden rounded-xl border shadow-xs">
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        {toolbar}
        <ExportButton excel={excel} getRows={rowsToExport} ticked={ticked.length} disabled={total === 0} />
      </div>
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id} className="hover:bg-transparent">
              {group.headers.map((header) => {
                const sorted = header.column.getIsSorted();
                const SortIcon = sorted === "asc" ? ArrowUp : sorted === "desc" ? ArrowDown : ChevronsUpDown;
                const content = flexRender(header.column.columnDef.header, header.getContext());
                const meta = header.column.columnDef.meta;
                return (
                  <TableHead
                    key={header.id}
                    aria-sort={sorted ? (sorted === "asc" ? "ascending" : "descending") : undefined}
                    className={cn(meta?.numeric && "text-right", meta?.className)}
                  >
                    {header.column.getCanSort() ? (
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className="hover:text-foreground focus-visible:ring-ring inline-flex cursor-pointer items-center gap-1 rounded outline-none focus-visible:ring-2"
                      >
                        {content}
                        <SortIcon className={cn("size-3.5", !sorted && "opacity-50")} aria-hidden />
                      </button>
                    ) : (
                      content
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {error && !data ? (
            <MessageRow columns={columnCount}>
              <ErrorState error={error} onRetry={onRetry} />
            </MessageRow>
          ) : !data ? (
            Array.from({ length: 6 }, (_, row) => (
              <TableRow key={row} className="hover:bg-transparent">
                {Array.from({ length: columnCount }, (_, cell) => (
                  <TableCell key={cell} className="py-4">
                    <Skeleton className="h-4 w-full max-w-32" />
                  </TableCell>
                ))}
              </TableRow>
            ))
          ) : rows.length === 0 ? (
            <MessageRow columns={columnCount}>{empty}</MessageRow>
          ) : (
            rows.map((row) => (
              <TableRow
                key={row.id}
                data-state={row.getIsSelected() ? "selected" : undefined}
                className={cn(onRowClick && "cursor-pointer")}
                onClick={(event) => {
                  // Buttons, links and open menus inside the row do their own thing.
                  const target = event.target as HTMLElement;
                  const inRow = event.currentTarget.contains(target);
                  if (inRow && !target.closest("button, a, input, [role=menuitem]")) onRowClick?.(row.original);
                }}
              >
                {row.getVisibleCells().map((cell) => {
                  const meta = cell.column.columnDef.meta;
                  return (
                    <TableCell key={cell.id} className={cn(meta?.numeric && "text-right tabular-nums", meta?.className)}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      {total > 0 && (
        <TableFooterBar total={total} pageIndex={pageIndex} pageSize={pageSize} pageCount={pageCount} onChange={goTo} />
      )}
    </section>
  );
}

interface ExportButtonProps<T> {
  excel: ExcelExport<T>;
  getRows: () => Promise<T[]>;
  ticked: number;
  disabled: boolean;
}

function ExportButton<T>({ excel, getRows, ticked, disabled }: ExportButtonProps<T>) {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await downloadExcel(excel.fileName, await getRows(), excel.columns);
    } catch (error) {
      toast.error("The Excel file couldn't be made", { description: toApiError(error).message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button variant="outline" size="sm" className="ml-auto" loading={busy} disabled={disabled} onClick={run}>
      <FileSpreadsheet />
      {ticked > 0 ? `Export Excel (${ticked})` : "Export Excel"}
    </Button>
  );
}

function MessageRow({ columns, children }: { columns: number; children: ReactNode }) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={columns} className="p-0 whitespace-normal">
        {children}
      </TableCell>
    </TableRow>
  );
}

interface FooterProps {
  total: number;
  pageIndex: number;
  pageSize: number;
  pageCount: number;
  onChange: (next: { pageIndex: number; pageSize: number }) => void;
}

function TableFooterBar({ total, pageIndex, pageSize, pageCount, onChange }: FooterProps) {
  const go = (index: number) => onChange({ pageIndex: index, pageSize });
  // Up to five page numbers around the current one.
  const start = Math.max(0, Math.min(pageIndex - 2, pageCount - 5));
  const pages = Array.from({ length: Math.min(5, pageCount) }, (_, i) => start + i);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t px-3 py-2.5">
      <nav aria-label="Pages" className="flex items-center gap-1">
        <Button variant="outline" size="icon-sm" aria-label="Previous page" disabled={pageIndex === 0} onClick={() => go(pageIndex - 1)}>
          <ChevronLeft />
        </Button>
        {pages.map((page) => (
          <Button
            key={page}
            variant={page === pageIndex ? "secondary" : "ghost"}
            size="icon-sm"
            aria-label={`Page ${page + 1}`}
            aria-current={page === pageIndex ? "page" : undefined}
            onClick={() => go(page)}
            className="text-[13px]"
          >
            {page + 1}
          </Button>
        ))}
        <Button variant="outline" size="icon-sm" aria-label="Next page" disabled={pageIndex >= pageCount - 1} onClick={() => go(pageIndex + 1)}>
          <ChevronRight />
        </Button>
      </nav>
      <div className="text-muted-foreground flex items-center gap-3 text-[13px]">
        <span>
          Showing {pageIndex * pageSize + 1} to {Math.min((pageIndex + 1) * pageSize, total)} of {total}
        </span>
        <Select value={String(pageSize)} onValueChange={(size) => onChange({ pageIndex: 0, pageSize: Number(size) })}>
          <SelectTrigger size="sm" aria-label="Rows per page" className="text-[13px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PAGE_SIZES.map((size) => (
              <SelectItem key={size} value={String(size)}>
                {size} rows
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
