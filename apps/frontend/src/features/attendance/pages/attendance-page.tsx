import { CalendarCheck, CalendarPlus } from "lucide-react";
import { useCallback, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ROUTES } from "@/config/routes";
import { useCan } from "@/features/auth";
import { Page } from "@/shared/components/page";
import { Panel } from "@/shared/components/panel";
import { SegmentedControl } from "@/shared/components/segmented-control";
import { EmptyState } from "@/shared/components/states";
import { Button } from "@/shared/components/ui/button";
import { formatDate, todayIso } from "@/shared/utils/format";
import { currentPeriod, periodDates } from "@/shared/utils/period";
import { ChangeDaysDialog } from "../components/change-days-dialog";
import { DayView, type PersonDay } from "../components/day-view";
import { MonthView } from "../components/month-view";
import { DayPicker, MonthPicker } from "../components/period-picker";
import { useAttendance } from "../hooks/use-attendance";

const VIEWS = [
  { value: "day", label: "One day" },
  { value: "month", label: "Whole month" },
] as const;

export default function AttendancePage() {
  const can = useCan();
  const canManage = can("attendance.manage");
  const [params, setParams] = useSearchParams();
  const view = params.get("view") === "month" ? "month" : "day";
  const [date, setDate] = useState(todayIso);
  const [period, setPeriod] = useState(currentPeriod);
  /** Empty means choosing the person in the dialog. */
  const [changing, setChanging] = useState<PersonDay[] | null>(null);

  const { data, error, refetch } = useAttendance(view === "month" ? periodDates(period) : { from: date, to: date });
  const change = useCallback((people: PersonDay[]) => setChanging(people), []);
  const table = { people: data?.employees, error, onRetry: refetch, canManage, onChange: change };

  if (data === null) {
    return (
      <Page title="Attendance">
        <Panel>
          <EmptyState
            icon={CalendarCheck}
            title="Attendance is off"
            description="Turn it on to let employees check in and out, and to see who is present."
            action={
              can("masters.manage") && (
                <Button size="sm" asChild>
                  <Link to={`${ROUTES.masters}?tab=attendance`}>Set up attendance</Link>
                </Button>
              )
            }
          />
        </Panel>
      </Page>
    );
  }
  return (
    <Page
      title="Attendance"
      description={data ? `Counted from ${formatDate(data.attendanceFrom)}. Corrections keep the name of who made them.` : undefined}
      actions={
        canManage && (
          <Button size="sm" disabled={!data} onClick={() => setChanging([])}>
            <CalendarPlus />
            Enter leave
          </Button>
        )
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl label="View" value={view} onChange={(value) => setParams({ view: value }, { replace: true })} options={VIEWS} />
        {view === "month" ? <MonthPicker value={period} onChange={setPeriod} /> : <DayPicker value={date} onChange={setDate} />}
      </div>
      {view === "month" ? <MonthView {...table} period={period} /> : <DayView key={date} {...table} date={date} />}
      {changing && (
        <ChangeDaysDialog
          people={changing}
          everyone={data?.employees ?? []}
          date={changing[0]?.day.date ?? (view === "day" ? date : (data?.today ?? date))}
          day={changing.length === 1 ? changing[0].day : undefined}
          onClose={() => setChanging(null)}
        />
      )}
    </Page>
  );
}
