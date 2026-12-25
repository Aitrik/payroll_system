import type { Tone } from "@/shared/components/status-badge";
import type { Day, DayStatus } from "../schemas/attendance.schemas";

/** `code` is for the month view. Statuses without one show as an empty day. */
export const DAY_STATUSES: Record<DayStatus, { label: string; code: string; tone: Tone }> = {
  present: { label: "Present", code: "P", tone: "success" },
  half_day: { label: "Half day", code: "½", tone: "warning" },
  leave: { label: "On leave", code: "L", tone: "info" },
  absent: { label: "Absent", code: "A", tone: "danger" },
  not_in: { label: "Not in yet", code: "?", tone: "secondary" },
  holiday: { label: "Holiday", code: "H", tone: "secondary" },
  day_off: { label: "Day off", code: "·", tone: "secondary" },
  upcoming: { label: "Upcoming", code: "", tone: "secondary" },
  not_tracked: { label: "Not counted", code: "", tone: "secondary" },
  not_employed: { label: "Not employed", code: "", tone: "secondary" },
};

/** "Casual leave", "Half day, Sick leave", "Holiday, Diwali" or only the status. */
export function describeDay({ status, leaveType, holiday }: Day): string {
  const { label } = DAY_STATUSES[status];
  if (status === "leave") return leaveType?.name ?? label;
  if (status === "half_day" && leaveType) return `${label}, ${leaveType.name}`;
  return status === "holiday" && holiday ? `${label}, ${holiday}` : label;
}

export const dayCode = ({ status, leaveType }: Day) => (status === "leave" && leaveType ? leaveType.code : DAY_STATUSES[status].code);

export interface MonthTotals {
  present: number;
  leave: number;
  absent: number;
  unpaid: number;
}

/** A half day counts as half present. `unpaid` is what the single days add up to. */
export function monthTotals(days: Day[]): MonthTotals {
  const count = (status: DayStatus) => days.filter((d) => d.status === status).length;
  const halves = count("half_day") / 2;
  return {
    present: count("present") + halves,
    leave: count("leave") + days.filter((d) => d.status === "half_day" && d.leaveType).length / 2,
    absent: count("absent"),
    unpaid: days.reduce((sum, d) => sum + d.unpaid, 0),
  };
}

/** "8 h 25 min" between two clock times. A night shift ends on the next day. */
export function workedTime({ checkIn, checkOut }: Pick<Day, "checkIn" | "checkOut">): string | null {
  if (!checkIn || !checkOut) return null;
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const worked = (minutes(checkOut) - minutes(checkIn) + 1440) % 1440;
  return `${Math.floor(worked / 60)} h ${worked % 60} min`;
}
