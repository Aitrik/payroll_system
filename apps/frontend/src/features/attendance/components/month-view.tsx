import type { ColumnDef } from "@tanstack/react-table";
import { useMemo, useState } from "react";
import { DepartmentFilter } from "@/features/departments";
import { DataTable } from "@/shared/components/data-table";
import { Person } from "@/shared/components/person";
import { SearchInput } from "@/shared/components/search-input";
import { EmptyState } from "@/shared/components/states";
import { Badge } from "@/shared/components/ui/badge";
import { cn } from "@/shared/utils/cn";
import type { ExcelColumn } from "@/shared/utils/excel";
import { formatDate, weekdayName } from "@/shared/utils/format";
import type { DayStatus, PersonAttendance, StaffDay } from "../schemas/attendance.schemas";
import { DAY_STATUSES, dayCode, describeDay, monthTotals, type MonthTotals } from "../service/attendance.service";
import type { PersonDay } from "./day-view";

const TOTALS: { key: keyof MonthTotals; label: string }[] = [
  { key: "present", label: "Present" },
  { key: "leave", label: "Leave" },
  { key: "absent", label: "Absent" },
  { key: "unpaid", label: "Unpaid days" },
];
const LEGEND: DayStatus[] = ["present", "half_day", "leave", "absent", "holiday", "day_off", "not_in"];

type Row = PersonAttendance & { totals: MonthTotals };

interface MonthViewProps {
  period: string;
  people: PersonAttendance[] | undefined;
  error: unknown;
  onRetry: () => void;
  canManage: boolean;
  onChange: (people: PersonDay[]) => void;
}

export function MonthView({ period, people, error, onRetry, canManage, onChange }: MonthViewProps) {
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("");
  const all = useMemo<Row[] | undefined>(() => people?.map((p) => ({ ...p, totals: monthTotals(p.days) })), [people]);
  const text = search.trim().toLowerCase();
  const rows = all?.filter(
    (p) => (!department || p.department === department) && (!text || `${p.name} ${p.employeeCode}`.toLowerCase().includes(text)),
  );

  const dates = useMemo(() => people?.[0]?.days.map((d) => d.date) ?? [], [people]);
  const { columns, excelColumns } = useMemo(() => {
    const dayNumber = (date: string) => String(Number(date.slice(8)));
    // The columns hold text and numbers.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const columns: ColumnDef<Row, any>[] = [
      {
        accessorKey: "name",
        header: "Employee",
        meta: { className: "bg-card sticky left-0 z-10 min-w-44 [&:is(th)]:bg-muted" },
        cell: ({ row }) => <Person name={row.original.name} detail={row.original.employeeCode} />,
      },
      ...dates.map((date, index): ColumnDef<Row> => ({
        id: date,
        header: () => (
          <span className="block text-center leading-tight" title={formatDate(date)}>
            <span className="block font-normal">{weekdayName(date, "short").slice(0, 2)}</span>
            {dayNumber(date)}
          </span>
        ),
        enableSorting: false,
        meta: { className: "min-w-8 px-0.5 text-center" },
        cell: ({ row: { original } }) => {
          const day = original.days[index];
          return <DayCell day={day} name={original.name} onClick={canManage ? () => onChange([{ ...original, day }]) : undefined} />;
        },
      })),
      ...TOTALS.map(({ key, label }): ColumnDef<Row> => ({ id: key, accessorFn: (p) => p.totals[key], header: label, meta: { numeric: true } })),
    ];
    const excelColumns: ExcelColumn<Row>[] = [
      { header: "Employee code", value: (p) => p.employeeCode },
      { header: "Name", value: (p) => p.name, width: 26 },
      { header: "Department", value: (p) => p.department },
      ...dates.map((date, index): ExcelColumn<Row> => ({ header: dayNumber(date), value: (p) => dayCode(p.days[index]), width: 5 })),
      ...TOTALS.map(({ key, label }): ExcelColumn<Row> => ({ header: label, value: (p) => p.totals[key], width: 12 })),
    ];
    return { columns, excelColumns };
  }, [dates, canManage, onChange]);

  return (
    <>
      <DataTable
        label="Attendance for the month"
        columns={columns}
        data={rows}
        error={error}
        onRetry={onRetry}
        getRowId={(p) => p.id}
        excel={{ fileName: `Attendance ${period.slice(0, 4)}-${period.slice(4)}`, columns: excelColumns }}
        toolbar={
          <>
            <SearchInput value={search} onChange={setSearch} placeholder="Search name or code" />
            <DepartmentFilter value={department} onChange={setDepartment} />
          </>
        }
        empty={<EmptyState title="Nobody here" description={all?.length ? "Try another search or department." : "Nobody was employed in this month."} />}
      />
      <ul aria-label="What the letters mean" className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-2 text-[13px]">
        {LEGEND.map((status) => (
          <li key={status} className="flex items-center gap-1.5">
            <Badge variant={DAY_STATUSES[status].tone} className="size-6 justify-center p-0">
              {DAY_STATUSES[status].code}
            </Badge>
            {DAY_STATUSES[status].label}
          </li>
        ))}
        <li className="self-center">Leave shows the code of its type.</li>
      </ul>
    </>
  );
}

function DayCell({ day, name, onClick }: { day: StaffDay; name: string; onClick?: () => void }) {
  const { tone } = DAY_STATUSES[day.status];
  const label = `${name}, ${formatDate(day.date)}: ${describeDay(day)}`;
  if (day.status === "not_employed" || day.status === "not_tracked") return <span title={label} className="sr-only">{label}</span>;
  const code = dayCode(day);
  const quiet = day.status === "day_off" || day.status === "upcoming";
  const badge = (
    <Badge variant={tone} className={cn("h-7 min-w-7 justify-center px-1", quiet && "bg-transparent", day.marked && "ring-ring/50 ring-1")}>
      {code}
    </Badge>
  );
  if (!onClick) return <span title={label} aria-label={label} role="img">{badge}</span>;
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className="focus-visible:ring-ring cursor-pointer rounded-md outline-none hover:opacity-70 focus-visible:ring-2"
    >
      {badge}
    </button>
  );
}
