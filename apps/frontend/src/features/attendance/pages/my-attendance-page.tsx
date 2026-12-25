import { CalendarCheck } from "lucide-react";
import { useState } from "react";
import { Page } from "@/shared/components/page";
import { Panel } from "@/shared/components/panel";
import { EmptyState, ErrorState, PageLoader } from "@/shared/components/states";
import { Badge } from "@/shared/components/ui/badge";
import { cn } from "@/shared/utils/cn";
import { formatDate, formatTime, weekdayName } from "@/shared/utils/format";
import { currentPeriod } from "@/shared/utils/period";
import { CheckInCard } from "../components/check-in-card";
import { MonthPicker } from "../components/period-picker";
import { useOwnAttendance } from "../hooks/use-attendance";
import type { Day } from "../schemas/attendance.schemas";
import { DAY_STATUSES, dayCode, describeDay, monthTotals } from "../service/attendance.service";

export default function MyAttendancePage() {
  const [period, setPeriod] = useState(currentPeriod);
  const { data, error, refetch } = useOwnAttendance(period);
  return (
    <Page title="My attendance" description="If a day isn't right, ask HR to correct it.">
      <CheckInCard />
      {error && !data ? (
        <Panel>
          <ErrorState error={error} onRetry={refetch} />
        </Panel>
      ) : data === undefined ? (
        <PageLoader />
      ) : data === null ? (
        <Panel>
          <EmptyState icon={CalendarCheck} title="Attendance is off" description="Your company doesn't use it at the moment." />
        </Panel>
      ) : (
        <Panel>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <MonthPicker value={period} onChange={setPeriod} />
            <Totals days={data.days} />
          </div>
          <MonthCalendar days={data.days} />
        </Panel>
      )}
    </Page>
  );
}

function Totals({ days }: { days: Day[] }) {
  const { present, leave, absent } = monthTotals(days);
  return (
    <p className="text-muted-foreground text-sm">
      <span className="text-foreground font-medium">{present}</span> present, <span className="text-foreground font-medium">{leave}</span> on leave,{" "}
      <span className="text-foreground font-medium">{absent}</span> absent
    </p>
  );
}

const WEEK = ["2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07", "2026-11-08"].map((d) => weekdayName(d, "short"));

/** Weeks start on Monday. */
function MonthCalendar({ days }: { days: Day[] }) {
  const firstColumn = days[0] ? ((new Date(`${days[0].date}T00:00:00`).getDay() + 6) % 7) + 1 : 1;
  return (
    <div>
      <div aria-hidden className="text-muted-foreground mb-1.5 grid grid-cols-7 gap-1.5 text-center text-[13px]">
        {WEEK.map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>
      <ol className="grid grid-cols-7 gap-1.5">
        {days.map((day, index) => (
          <DayBox key={day.date} day={day} style={index === 0 ? { gridColumnStart: firstColumn } : undefined} />
        ))}
      </ol>
    </div>
  );
}

function DayBox({ day, style }: { day: Day; style?: React.CSSProperties }) {
  const { tone } = DAY_STATUSES[day.status];
  const empty = ["upcoming", "not_tracked", "not_employed"].includes(day.status);
  return (
    <li style={style} className={cn("min-h-16 rounded-lg border p-1.5 sm:min-h-22 sm:p-2", empty && "bg-muted/40 border-dashed")}>
      <span className="sr-only">{formatDate(day.date)}</span>
      <span aria-hidden className="text-muted-foreground block text-[13px]">
        {Number(day.date.slice(8))}
      </span>
      {!empty && (
        <>
          <Badge variant={tone} className="mt-1 max-w-full px-1.5">
            <span className="truncate max-sm:hidden">{describeDay(day)}</span>
            <span aria-label={describeDay(day)} className="sm:hidden">
              {dayCode(day)}
            </span>
          </Badge>
          {day.checkIn && (
            <span className="text-muted-foreground mt-1 block text-xs max-sm:hidden">
              {formatTime(day.checkIn)}
              {day.checkOut && ` to ${formatTime(day.checkOut)}`}
            </span>
          )}
        </>
      )}
    </li>
  );
}
