import { Clock, LogIn, LogOut } from "lucide-react";
import { Panel } from "@/shared/components/panel";
import { ErrorState } from "@/shared/components/states";
import { StatusBadge } from "@/shared/components/status-badge";
import { Button } from "@/shared/components/ui/button";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { formatDate, formatTime, weekdayName } from "@/shared/utils/format";
import { currentPeriod } from "@/shared/utils/period";
import { useCheckIn, useCheckOut, useOwnAttendance } from "../hooks/use-attendance";
import type { OwnAttendance } from "../schemas/attendance.schemas";
import { DAY_STATUSES, workedTime } from "../service/attendance.service";

/** Today for the signed-in employee, with the Check in and Check out buttons. */
export function CheckInCard() {
  const { data, error, refetch } = useOwnAttendance(currentPeriod());
  if (data === null) return null;
  return (
    <Panel>
      {error && !data ? <ErrorState error={error} onRetry={refetch} /> : data ? <Today today={data.today} /> : <Skeleton className="h-12 w-full" />}
    </Panel>
  );
}

function describeToday({ checkIn, checkOut, blocked, openSince, status }: OwnAttendance["today"]): string {
  if (checkIn && checkOut) return `In at ${formatTime(checkIn)}, out at ${formatTime(checkOut)} (${workedTime({ checkIn, checkOut })}).`;
  if (checkIn) return `You checked in at ${formatTime(checkIn)}.`;
  if (openSince) return "You haven't checked out from yesterday yet.";
  if (blocked) return blocked;
  if (status === "holiday" || status === "day_off") return "You don't have to come in today. You can still check in if you work.";
  return "You haven't checked in yet.";
}

function Today({ today }: { today: OwnAttendance["today"] }) {
  const checkIn = useCheckIn();
  const checkOut = useCheckOut();
  const status = DAY_STATUSES[today.status];
  const busy = checkIn.isPending || checkOut.isPending;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <span className="bg-muted flex size-10 shrink-0 items-center justify-center rounded-lg border">
        <Clock className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1 basis-56">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
          {weekdayName(today.date)}, {formatDate(today.date)}
          <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
        </p>
        <p className="text-muted-foreground mt-0.5 text-sm" aria-live="polite">
          {describeToday(today)}
        </p>
      </div>
      <div className="flex gap-2">
        {today.openSince && (
          <Button variant={today.blocked && !today.checkOut ? "default" : "outline"} loading={checkOut.isPending} disabled={busy} onClick={() => checkOut.mutate(undefined)}>
            <LogOut />
            {today.checkOut ? "Check out again" : today.checkIn ? "Check out" : "Check out from yesterday"}
          </Button>
        )}
        {!today.blocked && (
          <Button variant="success" loading={checkIn.isPending} disabled={busy} onClick={() => checkIn.mutate(undefined)}>
            <LogIn />
            Check in
          </Button>
        )}
      </div>
    </div>
  );
}
