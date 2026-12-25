/** Works out what each day counts as. No database access. All dates are YYYY-MM-DD. */

export type Mark = "present" | "half_day" | "absent" | "leave";

export type DayStatus =
  | Mark
  | "holiday"
  | "day_off"
  /** Today, and they haven't checked in yet. */
  | "not_in"
  | "upcoming"
  /** Before the company started using attendance. */
  | "not_tracked"
  /** Before they joined or after they left. */
  | "not_employed";

export interface WorkCalendar {
  today: string;
  attendanceFrom: string;
  /** 0 is Sunday, 6 is Saturday. */
  daysOff: number[];
  alternateSaturdaysOff: boolean;
  /** Date to name. */
  holidays: Map<string, string>;
}

export interface DayRecord {
  mark: Mark | null;
  checkedIn: boolean;
  /** For leave, or for the other half of a half day. */
  leavePaid: boolean | null;
}

export interface Day {
  status: DayStatus;
  /** 0, 0.5 or 1. */
  unpaid: number;
}

export function isDayOff(date: string, { daysOff, alternateSaturdaysOff }: Pick<WorkCalendar, "daysOff" | "alternateSaturdaysOff">): boolean {
  const day = new Date(date);
  const weekday = day.getUTCDay();
  if (daysOff.includes(weekday)) return true;
  const week = Math.ceil(day.getUTCDate() / 7);
  return alternateSaturdaysOff && weekday === 6 && (week === 2 || week === 4);
}

const UNPAID: Record<Mark, (leavePaid: boolean | null) => number> = {
  present: () => 0,
  half_day: (leavePaid) => (leavePaid ? 0 : 0.5),
  absent: () => 1,
  leave: (leavePaid) => (leavePaid ? 0 : 1),
};

export function dayOf(date: string, person: { joined: string; left: string | null }, record: DayRecord | undefined, calendar: WorkCalendar): Day {
  const plain = (status: DayStatus): Day => ({ status, unpaid: 0 });
  if (date < person.joined || (person.left && date > person.left)) return plain("not_employed");
  if (date < calendar.attendanceFrom) return plain("not_tracked");
  // What HR decided comes before anything worked out.
  if (record?.mark) return { status: record.mark, unpaid: UNPAID[record.mark](record.leavePaid) };
  if (record?.checkedIn) return plain("present");
  if (calendar.holidays.has(date)) return plain("holiday");
  if (isDayOff(date, calendar)) return plain("day_off");
  if (date > calendar.today) return plain("upcoming");
  if (date === calendar.today) return plain("not_in");
  return { status: "absent", unpaid: 1 };
}

/**
 * The unpaid days to suggest for a month. Days off and holidays are normally paid, but not to
 * someone who earned nothing on any working day of a month that is over.
 */
export function unpaidDays(month: Day[]): number {
  const employed = month.filter((d) => d.status !== "not_employed");
  const total = employed.reduce((sum, d) => sum + d.unpaid, 0);
  const stillOpen = employed.some((d) => d.status === "not_tracked" || d.status === "upcoming" || d.status === "not_in");
  const working = employed.filter((d) => d.status !== "holiday" && d.status !== "day_off");
  const earnedNothing = working.length > 0 && working.every((d) => d.unpaid === 1);
  return earnedNothing && !stillOpen ? employed.length : total;
}
