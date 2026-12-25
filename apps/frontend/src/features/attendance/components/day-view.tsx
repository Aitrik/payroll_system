import type { ColumnDef, RowSelectionState } from "@tanstack/react-table";
import { Check, CircleX, Clock, Palmtree, Pencil } from "lucide-react";
import { useMemo, useState } from "react";
import { DepartmentFilter } from "@/features/departments";
import { DataTable } from "@/shared/components/data-table";
import { FilterSelect } from "@/shared/components/filter-select";
import { Person } from "@/shared/components/person";
import { SearchInput } from "@/shared/components/search-input";
import { StatCard } from "@/shared/components/stat-card";
import { EmptyState } from "@/shared/components/states";
import { StatusBadge } from "@/shared/components/status-badge";
import { Button } from "@/shared/components/ui/button";
import type { ExcelColumn } from "@/shared/utils/excel";
import { formatTime } from "@/shared/utils/format";
import type { DayStatus, PersonAttendance, StaffDay } from "../schemas/attendance.schemas";
import { DAY_STATUSES, describeDay, workedTime } from "../service/attendance.service";

export type PersonDay = Omit<PersonAttendance, "days"> & { day: StaffDay };

interface DayViewProps {
  date: string;
  people: PersonAttendance[] | undefined;
  error: unknown;
  onRetry: () => void;
  canManage: boolean;
  onChange: (people: PersonDay[]) => void;
}

const FILTERS: DayStatus[] = ["present", "half_day", "leave", "absent", "not_in", "day_off", "holiday"];

const EXCEL_COLUMNS: ExcelColumn<PersonDay>[] = [
  { header: "Employee code", value: (p) => p.employeeCode },
  { header: "Name", value: (p) => p.name, width: 26 },
  { header: "Department", value: (p) => p.department },
  { header: "Date", value: (p) => p.day.date, type: "date" },
  { header: "Status", value: (p) => describeDay(p.day), width: 24 },
  { header: "Checked in", value: (p) => p.day.checkIn },
  { header: "Checked out", value: (p) => p.day.checkOut },
  { header: "Time worked", value: (p) => workedTime(p.day) },
  { header: "Note", value: (p) => p.day.note, width: 30 },
  { header: "Changed by", value: (p) => p.day.changedBy, width: 22 },
];

export function DayView({ date, people, error, onRetry, canManage, onChange }: DayViewProps) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [department, setDepartment] = useState("");
  const [selected, setSelected] = useState<RowSelectionState>({});

  const all = useMemo<PersonDay[] | undefined>(
    () =>
      people
        ?.map(({ days, ...person }) => ({ ...person, day: days.find((d) => d.date === date)! }))
        .filter((p) => p.day && p.day.status !== "not_employed"),
    [people, date],
  );
  const text = search.trim().toLowerCase();
  const rows = all?.filter(
    (p) =>
      (!status || p.day.status === status) &&
      (!department || p.department === department) &&
      (!text || `${p.name} ${p.employeeCode}`.toLowerCase().includes(text)),
  );
  const chosen = rows?.filter((p) => selected[p.id]) ?? [];
  const count = (...statuses: DayStatus[]) => all?.filter((p) => statuses.includes(p.day.status)).length ?? 0;
  const stat = { loading: !all };

  // The columns hold text and numbers.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const columns = useMemo<ColumnDef<PersonDay, any>[]>(
    () => [
      { accessorKey: "name", header: "Employee", cell: ({ row }) => <Person name={row.original.name} detail={row.original.employeeCode} /> },
      { id: "department", accessorFn: (p) => p.department ?? undefined, sortUndefined: "last", header: "Department", cell: (c) => c.getValue() || "—" },
      {
        id: "status",
        accessorFn: (p) => describeDay(p.day),
        header: "Status",
        cell: ({ row: { original } }) => <StatusBadge tone={DAY_STATUSES[original.day.status].tone}>{describeDay(original.day)}</StatusBadge>,
      },
      { id: "in", accessorFn: (p) => p.day.checkIn ?? undefined, sortUndefined: "last", header: "In", cell: ({ row }) => formatTime(row.original.day.checkIn) },
      { id: "out", accessorFn: (p) => p.day.checkOut ?? undefined, sortUndefined: "last", header: "Out", cell: ({ row }) => formatTime(row.original.day.checkOut) },
      { id: "worked", accessorFn: (p) => workedTime(p.day) ?? undefined, enableSorting: false, header: "Worked", cell: (c) => c.getValue() ?? "—" },
      {
        id: "note",
        accessorFn: (p) => p.day.note ?? "",
        header: "Note",
        enableSorting: false,
        meta: { className: "whitespace-normal" },
        cell: ({ row: { original } }) => (
          <span className="block max-w-56">
            {original.day.note}
            {original.day.changedBy && <span className="text-muted-foreground block text-[13px]">Changed by {original.day.changedBy}</span>}
          </span>
        ),
      },
      ...(canManage
        ? [
            {
              id: "actions",
              header: () => <span className="sr-only">Actions</span>,
              enableSorting: false,
              meta: { className: "w-12" },
              cell: ({ row }) => (
                <Button variant="ghost" size="icon-sm" aria-label={`Correct ${row.original.name}`} onClick={() => onChange([row.original])}>
                  <Pencil />
                </Button>
              ),
            } satisfies ColumnDef<PersonDay>,
          ]
        : []),
    ],
    [canManage, onChange],
  );

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard {...stat} label="Present" color="good" icon={Check} value={count("present", "half_day")} hint={`of ${all?.length ?? 0} people`} />
        <StatCard {...stat} label="Not in yet" color="waiting" icon={Clock} value={count("not_in")} hint="Today only" />
        <StatCard {...stat} label="On leave" color="info" icon={Palmtree} value={count("leave")} hint="Paid and unpaid" />
        <StatCard {...stat} label="Absent" color="bad" icon={CircleX} value={count("absent")} hint="No check-in and no leave" />
      </div>
      <DataTable
        label="Attendance"
        columns={columns}
        data={rows}
        error={error}
        onRetry={onRetry}
        getRowId={(p) => p.id}
        onRowClick={canManage ? (p) => onChange([p]) : undefined}
        selection={canManage ? { value: selected, onChange: setSelected } : undefined}
        excel={{ fileName: `Attendance ${date}`, columns: EXCEL_COLUMNS }}
        toolbar={
          <>
            <SearchInput value={search} onChange={setSearch} placeholder="Search name or code" />
            <FilterSelect
              label="Status"
              allLabel="All statuses"
              value={status}
              onChange={setStatus}
              options={FILTERS.map((value) => ({ value, label: DAY_STATUSES[value].label }))}
            />
            <DepartmentFilter value={department} onChange={setDepartment} />
            {chosen.length > 0 && (
              <Button size="sm" onClick={() => onChange(chosen)}>
                <Pencil />
                Change {chosen.length} selected
              </Button>
            )}
          </>
        }
        empty={<EmptyState title="Nobody here" description={all?.length ? "Try another search, status or department." : "Nobody was employed on this day."} />}
      />
    </>
  );
}
