import type { Prisma } from "@prisma/client";
import { refuseOwn } from "../common/context/request-context.js";
import type { DbClient } from "../common/database/prisma.js";
import { withTenant } from "../common/database/prisma.js";
import { ConflictError, NotFoundError, ValidationError } from "../common/errors/app-error.js";
import { toIsoDate } from "../common/format.js";
import { addDays, dateIn, datesBetween, momentOf, timeIn } from "../common/time-zone.js";
import { dayOf, isDayOff, unpaidDays, type Day, type Mark, type WorkCalendar } from "./attendance-days.js";

/** How long after checking in someone can still check out, so a night shift can end the next morning. */
const LONGEST_SHIFT_MS = 16 * 3_600_000;
const NOT_USED = "Your company doesn't use attendance yet. It can be turned on under Masters.";

type Tx = Prisma.TransactionClient;
type Calendar = WorkCalendar & { timezone: string };

const PERSON = {
  id: true, publicId: true, userId: true, employeeCode: true, firstName: true, lastName: true, department: true,
  dateOfJoining: true, dateOfLeaving: true, status: true,
} satisfies Prisma.EmployeeSelect;
type Person = Prisma.EmployeeGetPayload<{ select: typeof PERSON }>;

const WITH_LEAVE = { leaveType: { select: { id: true, name: true, code: true, paid: true } } } satisfies Prisma.AttendanceInclude;
type Record_ = Prisma.AttendanceGetPayload<{ include: typeof WITH_LEAVE }>;

export interface PersonDay extends Day {
  date: string;
  record?: Record_;
}
export interface PersonDays {
  person: Person;
  days: PersonDay[];
}

export interface DayChange {
  employeeIds: string[];
  from: string;
  to: string;
  /** "auto" goes back to what the check-in says. */
  status: Mark | "auto";
  leaveTypeId: string | null;
  note: string | null;
  /** HH:MM. Missing leaves the time as it is; null removes it. */
  checkIn?: string | null;
  checkOut?: string | null;
}

const employment = (p: Person) => ({ joined: toIsoDate(p.dateOfJoining), left: p.dateOfLeaving && toIsoDate(p.dateOfLeaving) });
/** Left with no last working day: nobody can say which days they should have been in. */
const isTracked = (p: Person) => p.status !== "terminated" || p.dateOfLeaving !== null;
const readable = (date: string) => new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const fullName = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`.trim();

export class AttendanceRepository {
  constructor(private readonly db: DbClient) {}

  /** Null while the company doesn't use attendance. */
  private async calendar(tx: Tx, companyId: bigint, from?: string, to?: string): Promise<Calendar | null> {
    const company = await tx.company.findUniqueOrThrow({
      where: { id: companyId }, select: { timezone: true, attendanceFrom: true, daysOff: true, alternateSaturdaysOff: true },
    });
    if (!company.attendanceFrom) return null;
    const today = dateIn(company.timezone, new Date());
    const holidays = await tx.holiday.findMany({
      where: { companyId, OR: [{ date: new Date(today) }, { date: { gte: new Date(from ?? today), lte: new Date(to ?? today) } }] }, select: { date: true, name: true },
    });
    return {
      timezone: company.timezone,
      today,
      attendanceFrom: toIsoDate(company.attendanceFrom),
      daysOff: company.daysOff,
      alternateSaturdaysOff: company.alternateSaturdaysOff,
      holidays: new Map(holidays.map((h) => [toIsoDate(h.date), h.name])),
    };
  }

  private async daysOf(tx: Tx, companyId: bigint, people: Person[], from: string, to: string, calendar: Calendar): Promise<PersonDays[]> {
    const records = await tx.attendance.findMany({
      where: { companyId, employeeId: { in: people.map((p) => p.id) }, date: { gte: new Date(from), lte: new Date(to) } },
      include: WITH_LEAVE,
    });
    const recordOf = new Map(records.map((r) => [`${r.employeeId} ${toIsoDate(r.date)}`, r]));
    const dates = datesBetween(from, to);
    return people.map((person) => {
      const dated = employment(person);
      const days = dates.map((date) => {
        const record = recordOf.get(`${person.id} ${date}`);
        const known = record && { mark: record.mark, checkedIn: !!record.checkInAt, leavePaid: record.leaveType?.paid ?? null };
        return { date, record, ...dayOf(date, dated, known, calendar) };
      });
      return { person, days };
    });
  }

  /** Everyone employed at some point between the two dates, with each of their days. */
  async list(companyId: bigint, from: string, to: string) {
    return withTenant(this.db, companyId, async (tx) => {
      const calendar = await this.calendar(tx, companyId, from, to);
      if (!calendar) return null;
      const people = (await tx.employee.findMany({
        where: {
          companyId, dateOfJoining: { lte: new Date(to) }, OR: [{ dateOfLeaving: null }, { dateOfLeaving: { gte: new Date(from) } }],
        },
        orderBy: { employeeCode: "asc" }, select: PERSON,
      })).filter(isTracked);
      const rows = await this.daysOf(tx, companyId, people, from, to, calendar);
      const changers = [...new Set(rows.flatMap((r) => r.days.flatMap((d) => d.record?.changedBy ?? [])))];
      const users = await tx.user.findMany({ where: { companyId, id: { in: changers } }, select: { id: true, firstName: true, lastName: true } });
      return { calendar, rows, changedBy: new Map(users.map((u) => [u.id, fullName(u)])) };
    });
  }

  /** One signed-in employee's own month, and what they can do now. */
  async own(companyId: bigint, userId: bigint, from: string, to: string) {
    return withTenant(this.db, companyId, async (tx) => {
      const person = await this.requireOwn(tx, companyId, userId);
      const calendar = await this.calendar(tx, companyId, from, to);
      if (!calendar) return null;
      const [{ days }] = await this.daysOf(tx, companyId, [person], from, to, calendar);
      return { calendar, days, today: await this.today(tx, companyId, person, calendar) };
    });
  }

  async checkIn(companyId: bigint, userId: bigint) {
    return withTenant(this.db, companyId, async (tx) => {
      const { person, calendar } = await this.requireChecking(tx, companyId, userId);
      const today = await this.today(tx, companyId, person, calendar);
      if (today.blocked) throw new ConflictError(today.blocked);
      const key = { companyId, employeeId: person.id, date: new Date(calendar.today) };
      const { count } = await tx.attendance.createMany({ data: [{ ...key, checkInAt: new Date() }], skipDuplicates: true });
      // Two taps, or two devices: only the first counts.
      if (count === 0) throw new ConflictError("You have already checked in today");
      return this.today(tx, companyId, person, calendar);
    });
  }

  async checkOut(companyId: bigint, userId: bigint) {
    return withTenant(this.db, companyId, async (tx) => {
      const { person, calendar } = await this.requireChecking(tx, companyId, userId);
      const { open } = await this.today(tx, companyId, person, calendar);
      if (!open) throw new ConflictError("Check in first");
      await tx.attendance.update({ where: { id: open.id }, data: { checkOutAt: new Date() } });
      return this.today(tx, companyId, person, calendar);
    });
  }

  private async requireOwn(tx: Tx, companyId: bigint, userId: bigint): Promise<Person> {
    const person = await tx.employee.findFirst({ where: { companyId, userId }, select: PERSON });
    if (!person) throw new NotFoundError("You have no employee record, so there is no attendance to show");
    return person;
  }

  private async requireChecking(tx: Tx, companyId: bigint, userId: bigint) {
    const person = await this.requireOwn(tx, companyId, userId);
    const calendar = await this.calendar(tx, companyId);
    if (!calendar) throw new ValidationError(NOT_USED);
    return { person, calendar };
  }

  /** `open` is what a check-out now would end: today's check-in, or last night's shift. */
  private async today(tx: Tx, companyId: bigint, person: Person, calendar: Calendar) {
    const { today } = calendar;
    const recent = await tx.attendance.findMany({
      where: { companyId, employeeId: person.id, date: { gte: new Date(addDays(today, -1)), lte: new Date(today) } }, include: WITH_LEAVE,
    });
    const record = recent.find((r) => toIsoDate(r.date) === today);
    const lastNight = recent.find((r) => r !== record && r.checkInAt && !r.checkOutAt && Date.now() - r.checkInAt.getTime() < LONGEST_SHIFT_MS);
    const day = dayOf(today, employment(person), record && {
      mark: record.mark, checkedIn: !!record.checkInAt, leavePaid: record.leaveType?.paid ?? null,
    }, calendar);

    let blocked: string | null = null;
    if (!isTracked(person) || day.status === "not_employed") blocked = "You aren't employed on this date";
    else if (day.status === "not_tracked") blocked = "Attendance hasn't started yet";
    else if (record?.checkInAt) blocked = "You have already checked in today";
    else if (record?.mark) blocked = "Today has already been filled in for you. Ask HR if it isn't right.";
    return { ...day, date: today, record, blocked, open: record?.checkInAt ? record : lastNight };
  }

  /** What HR says about one or more days. Returns how many days changed. */
  async change(companyId: bigint, actorId: bigint, input: DayChange): Promise<number> {
    const { from, to, status } = input;
    const oneDay = from === to;
    return withTenant(this.db, companyId, async (tx) => {
      const calendar = await this.calendar(tx, companyId, from, to);
      if (!calendar) throw new ValidationError(NOT_USED);
      if (from < calendar.attendanceFrom) throw new ValidationError(`Attendance starts on ${readable(calendar.attendanceFrom)}`);
      if (to > calendar.today && status !== "leave" && status !== "auto") throw new ValidationError("Only leave can be entered for days to come");
      if (input.leaveTypeId) {
        const type = await tx.leaveType.findFirst({ where: { id: input.leaveTypeId, companyId }, select: { id: true } });
        if (!type) throw new NotFoundError("Leave type not found");
      }
      const people = await tx.employee.findMany({ where: { companyId, publicId: { in: input.employeeIds } }, select: PERSON });
      if (people.length !== new Set(input.employeeIds).size) throw new NotFoundError("Employee not found");
      for (const person of people) refuseOwn(person.userId, "attendance");

      // A week of leave shouldn't use up the Sunday in it. A single day is taken as meant.
      const works = (date: string) => oneDay || (!calendar.holidays.has(date) && !isDayOff(date, calendar));
      const before = await this.daysOf(tx, companyId, people, from, to, calendar);
      const targets = before.flatMap(({ person, days }) =>
        isTracked(person) ? days.filter((d) => d.status !== "not_employed" && works(d.date)).map((day) => ({ person, day })) : []);
      if (targets.length === 0) throw new ValidationError("There is no working day to change. They may not be employed then.");

      const changed = { changedBy: actorId, changedAt: new Date() };
      const where = { companyId, employeeId: { in: people.map((p) => p.id) }, date: { gte: new Date(from), lte: new Date(to) } };
      if (status === "auto") {
        await tx.attendance.updateMany({ where, data: { mark: null, leaveTypeId: null, note: null, ...changed } });
      } else {
        // One statement for everyone, which leaves their own check-in times alone.
        await tx.$executeRaw`
          INSERT INTO attendance (company_id, employee_id, date, mark, leave_type_id, note, changed_by, changed_at)
          SELECT ${companyId}::bigint, t.employee_id, t.date, ${status}::attendance_mark, ${input.leaveTypeId}::uuid, ${input.note}::text,
            ${actorId}::bigint, timezone('UTC', ${changed.changedAt}::timestamptz)
          FROM unnest(${targets.map((t) => t.person.id)}::bigint[], ${targets.map((t) => t.day.date)}::text[]::date[]) AS t (employee_id, date)
          ON CONFLICT (company_id, employee_id, date) DO UPDATE SET
            mark = excluded.mark, leave_type_id = excluded.leave_type_id, note = excluded.note,
            changed_by = excluded.changed_by, changed_at = excluded.changed_at`;
      }
      if (input.checkIn !== undefined || input.checkOut !== undefined) await this.changeTimes(tx, companyId, targets[0], input, calendar, changed);
      if (status === "auto") await tx.attendance.deleteMany({ where: { ...where, mark: null, checkInAt: null } });

      const time = (at: Date | null | undefined) => (at ? timeIn(calendar.timezone, at) : null);
      await tx.auditLog.create({
        data: {
          companyId, actorId, action: "attendance.changed", entityType: "employee",
          entityId: people.length === 1 ? people[0].publicId : null,
          before: targets.slice(0, 200).map(({ person, day }) => ({
            employee: person.employeeCode, date: day.date, status: day.status, leave: day.record?.leaveType?.code ?? null,
            checkIn: time(day.record?.checkInAt), checkOut: time(day.record?.checkOutAt),
          })),
          after: { ...input, employeeIds: people.map((p) => p.employeeCode) },
        },
      });
      return targets.length;
    });
  }

  private async changeTimes(
    tx: Tx, companyId: bigint, { person, day }: { person: Person; day: PersonDay }, { checkIn, checkOut }: DayChange, calendar: Calendar,
    changed: { changedBy: bigint; changedAt: Date },
  ) {
    const at = (time: string) => momentOf(calendar.timezone, day.date, time);
    const started = checkIn === undefined ? (day.record?.checkInAt ?? null) : checkIn && at(checkIn);
    let ended = checkOut === undefined ? (day.record?.checkOutAt ?? null) : checkOut && at(checkOut);
    if (ended && !started) throw new ValidationError("Enter the check-in time too");
    // A night shift ends on the next date.
    if (started && ended && ended <= started && checkOut) ended = momentOf(calendar.timezone, addDays(day.date, 1), checkOut);
    if (started && ended && (ended < started || ended.getTime() - started.getTime() > LONGEST_SHIFT_MS)) {
      throw new ValidationError("The check-out is before the check-in");
    }
    if ((started && started > new Date()) || (ended && ended > new Date())) throw new ValidationError("This time hasn't come yet");
    const key = { companyId, employeeId: person.id, date: new Date(day.date) };
    const data = { checkInAt: started || null, checkOutAt: ended || null, ...changed };
    await tx.attendance.upsert({ where: { companyId_employeeId_date: key }, create: { ...key, ...data }, update: data });
  }

  /** For a payroll draft: the unpaid days each person's attendance shows in that month. */
  async unpaidInMonth(tx: Tx, companyId: bigint, employeeIds: bigint[], from: string, to: string) {
    const calendar = await this.calendar(tx, companyId, from, to);
    if (!calendar || calendar.attendanceFrom > to) return null;
    const people = (await tx.employee.findMany({ where: { companyId, id: { in: employeeIds } }, select: PERSON })).filter(isTracked);
    const rows = await this.daysOf(tx, companyId, people, from, to, calendar);
    return {
      /** The part of the month that attendance covers so far. */
      from: calendar.attendanceFrom > from ? calendar.attendanceFrom : from,
      to: calendar.today < to ? calendar.today : to,
      unpaidOf: new Map(rows.map(({ person, days }) => [person.id, unpaidDays(days)])),
      ownerOf: new Map(people.map((p) => [p.id, p.userId])),
    };
  }
}
