import { z } from "zod";
import { apiCommand, apiRequest, ENDPOINTS } from "@/shared/api";
import { attendanceSchema, ownAttendanceSchema, type DayChange } from "../schemas/attendance.schemas";

export interface DateRange {
  from: string;
  to: string;
}

export const attendanceApi = {
  own: async (params: DateRange) => (await apiRequest({ url: ENDPOINTS.attendance.own, params }, ownAttendanceSchema)).data,
  list: async (params: DateRange) => (await apiRequest({ url: ENDPOINTS.attendance.list, params }, attendanceSchema)).data,
  checkIn: () => apiCommand({ url: ENDPOINTS.attendance.checkIn, method: "POST" }),
  checkOut: () => apiCommand({ url: ENDPOINTS.attendance.checkOut, method: "POST" }),
  change: async (data: DayChange) =>
    (await apiRequest({ url: ENDPOINTS.attendance.list, method: "PUT", data }, z.object({ data: z.object({ days: z.number() }) }))).data.days,
};
