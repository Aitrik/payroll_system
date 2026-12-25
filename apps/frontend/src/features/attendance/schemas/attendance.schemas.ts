import { z } from "zod";
import { isoDate } from "@/shared/validators";

const status = z.enum(["present", "half_day", "absent", "leave", "holiday", "day_off", "not_in", "upcoming", "not_tracked", "not_employed"]);
export type DayStatus = z.infer<typeof status>;

/** HH:MM on the company's clock. */
const time = z.string().nullable();

export const daySchema = z.object({
  date: z.string(),
  status,
  /** 0, 0.5 or 1. */
  unpaid: z.number(),
  holiday: z.string().nullable(),
  checkIn: time,
  checkOut: time,
  leaveType: z.object({ id: z.string(), name: z.string(), code: z.string(), paid: z.boolean() }).nullable(),
});
export type Day = z.infer<typeof daySchema>;

export const ownAttendanceSchema = z.object({
  /** Null while the company doesn't use attendance. */
  data: z
    .object({
      attendanceFrom: z.string(),
      today: z.object({
        date: z.string(),
        status,
        checkIn: time,
        checkOut: time,
        /** Why they can't check in now, or null when they can. */
        blocked: z.string().nullable(),
        /** The check-in that checking out would end. It can be last night's. */
        openSince: z.string().nullable(),
      }),
      days: z.array(daySchema),
    })
    .nullable(),
});
export type OwnAttendance = NonNullable<z.infer<typeof ownAttendanceSchema>["data"]>;

const staffDaySchema = daySchema.extend({
  note: z.string().nullable(),
  /** Filled in by a person instead of worked out. */
  marked: z.boolean(),
  changedBy: z.string().nullable(),
  changedAt: z.string().nullable(),
});
export type StaffDay = z.infer<typeof staffDaySchema>;

const personSchema = z.object({
  id: z.string(),
  name: z.string(),
  employeeCode: z.string(),
  department: z.string().nullable(),
  days: z.array(staffDaySchema),
});
export type PersonAttendance = z.infer<typeof personSchema>;

export const attendanceSchema = z.object({
  data: z.object({ attendanceFrom: z.string(), today: z.string(), employees: z.array(personSchema) }).nullable(),
});

export const changeFormSchema = z
  .object({
    employeeId: z.string(),
    from: isoDate("Choose a date"),
    to: isoDate("Choose a date"),
    status: z.enum(["present", "half_day", "absent", "leave", "auto"]),
    leaveTypeId: z.string(),
    checkIn: z.string(),
    checkOut: z.string(),
    note: z.string().trim().max(200, "Use up to 200 characters"),
  })
  .superRefine((v, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (!v.employeeId) issue("employeeId", "Choose an employee");
    if (v.to < v.from) issue("to", "This is before the first day");
    if (v.status === "leave" && !v.leaveTypeId) issue("leaveTypeId", "Choose the kind of leave");
    if (v.checkOut && !v.checkIn) issue("checkIn", "Enter the check-in time too");
  });
export type ChangeForm = z.output<typeof changeFormSchema>;

export interface DayChange {
  employeeIds: string[];
  from: string;
  to: string;
  status: ChangeForm["status"];
  leaveTypeId: string | null;
  note: string | null;
  /** Left out when they stay as they are. */
  checkIn?: string | null;
  checkOut?: string | null;
}
