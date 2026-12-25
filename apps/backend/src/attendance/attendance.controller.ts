import type { Request, Response } from "express";
import { z } from "zod";
import { currentCompanyId, currentUser } from "../common/context/request-context.js";
import { ValidationError } from "../common/errors/app-error.js";
import { addDays, timeIn } from "../common/time-zone.js";
import type { AttendanceRepository, PersonDay } from "./attendance.repository.js";

const date = z.string().date();
const rangeSchema = z.object({ from: date, to: date })
  .refine((r) => r.to >= r.from, "The end is before the start")
  .refine((r) => r.to < addDays(r.from, 31), "Ask for at most 31 days");

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a time such as 09:30").nullable().optional();
const changeSchema = z.object({
  employeeIds: z.array(z.string().uuid()).min(1).max(1000),
  from: date,
  to: date,
  status: z.enum(["present", "half_day", "absent", "leave", "auto"]),
  leaveTypeId: z.string().uuid().nullish().transform((v) => v ?? null),
  note: z.string().trim().max(200).nullish().transform((v) => v || null),
  checkIn: time,
  checkOut: time,
})
  .refine((c) => c.to >= c.from, "The end is before the start")
  .refine((c) => c.to < addDays(c.from, 92), "Change at most 3 months at once")
  .refine((c) => c.status !== "leave" || c.leaveTypeId, "Choose the kind of leave")
  .refine((c) => c.status === "leave" || c.status === "half_day" || !c.leaveTypeId, "Only leave and half days have a leave type")
  .refine((c) => (c.checkIn === undefined && c.checkOut === undefined) || (c.employeeIds.length === 1 && c.from === c.to),
    "Times can be changed for one person and one day at a time");

/** Form errors from .refine() have no field, so say what is wrong instead of "Validation failed". */
function parse<S extends z.ZodTypeAny>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const general = result.error.flatten().formErrors[0];
  if (general) throw new ValidationError(general);
  throw result.error;
}

function serializeDay({ date, status, unpaid, record }: PersonDay, timezone: string, holidays: Map<string, string>) {
  const clock = (at: Date | null | undefined) => (at ? timeIn(timezone, at) : null);
  return {
    date,
    status,
    unpaid,
    holiday: holidays.get(date) ?? null,
    checkIn: clock(record?.checkInAt),
    checkOut: clock(record?.checkOutAt),
    leaveType: record?.leaveType ?? null,
  };
}

export class AttendanceController {
  constructor(private readonly repo: AttendanceRepository) {}

  list = async (req: Request, res: Response): Promise<void> => {
    const { from, to } = parse(rangeSchema, req.query);
    const found = await this.repo.list(currentCompanyId(), from, to);
    if (!found) {
      res.json({ data: null });
      return;
    }
    const { calendar, rows, changedBy } = found;
    res.json({
      data: {
        attendanceFrom: calendar.attendanceFrom,
        today: calendar.today,
        employees: rows.map(({ person, days }) => ({
          id: person.publicId,
          name: `${person.firstName} ${person.lastName}`.trim(),
          employeeCode: person.employeeCode,
          department: person.department,
          days: days.map((day) => ({
            ...serializeDay(day, calendar.timezone, calendar.holidays),
            note: day.record?.note ?? null,
            // Filled in by a person instead of worked out.
            marked: !!day.record?.mark,
            changedBy: day.record?.changedBy ? (changedBy.get(day.record.changedBy) ?? "Someone who has left") : null,
            changedAt: day.record?.changedAt?.toISOString() ?? null,
          })),
        })),
      },
    });
  };

  change = async (req: Request, res: Response): Promise<void> => {
    const { companyId, userId } = currentUser();
    res.json({ data: { days: await this.repo.change(companyId, userId, parse(changeSchema, req.body)) } });
  };

  own = async (req: Request, res: Response): Promise<void> => {
    const { companyId, userId } = currentUser();
    const { from, to } = parse(rangeSchema, req.query);
    const found = await this.repo.own(companyId, userId, from, to);
    res.json({
      data: found && {
        attendanceFrom: found.calendar.attendanceFrom,
        today: this.serializeToday(found.today, found.calendar.timezone),
        days: found.days.map((day) => serializeDay(day, found.calendar.timezone, found.calendar.holidays)),
      },
    });
  };

  checkIn = async (_req: Request, res: Response): Promise<void> => {
    const { companyId, userId } = currentUser();
    await this.repo.checkIn(companyId, userId);
    res.status(204).end();
  };

  checkOut = async (_req: Request, res: Response): Promise<void> => {
    const { companyId, userId } = currentUser();
    await this.repo.checkOut(companyId, userId);
    res.status(204).end();
  };

  private serializeToday({ date, status, record, blocked, open }: NonNullable<Awaited<ReturnType<AttendanceRepository["own"]>>>["today"], timezone: string) {
    const clock = (at: Date | null | undefined) => (at ? timeIn(timezone, at) : null);
    return {
      date,
      status,
      checkIn: clock(record?.checkInAt),
      checkOut: clock(record?.checkOutAt),
      /** Why they can't check in now, or null when they can. */
      blocked,
      /** The check-in a check-out would end. It can be last night's. */
      openSince: open?.checkInAt?.toISOString() ?? null,
    };
  }
}
