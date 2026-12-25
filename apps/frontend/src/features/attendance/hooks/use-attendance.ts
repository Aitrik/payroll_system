import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { periodDates } from "@/shared/utils/period";
import { attendanceApi, type DateRange } from "../api/attendance.api";

const attendanceKeys = {
  all: ["attendance"] as const,
  own: (range: DateRange) => ["attendance", "own", range] as const,
  list: (range: DateRange) => ["attendance", "list", range] as const,
};

/** The signed-in person's own month. */
export function useOwnAttendance(period: string) {
  const range = periodDates(period);
  return useQuery({ queryKey: attendanceKeys.own(range), queryFn: () => attendanceApi.own(range), placeholderData: keepPreviousData });
}

/** Everyone's days. Loaded again when HR comes back to the page, because people check in all morning. */
export const useAttendance = (range: DateRange, enabled = true) =>
  useQuery({
    queryKey: attendanceKeys.list(range),
    queryFn: () => attendanceApi.list(range),
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: true,
    staleTime: 30_000,
    enabled,
  });

function useAttendanceChange<Input>(change: (input: Input) => Promise<unknown>, message: string, silent = false) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    meta: { silent },
    onSuccess: () => {
      toast.success(message);
    },
    // Also after an error: someone else may have filled in the day meanwhile.
    onSettled: () => queryClient.invalidateQueries({ queryKey: attendanceKeys.all }),
  });
}
export const useCheckIn = () => useAttendanceChange(attendanceApi.checkIn, "You're checked in");
export const useCheckOut = () => useAttendanceChange(attendanceApi.checkOut, "You're checked out");
export const useChangeDays = () => useAttendanceChange(attendanceApi.change, "Attendance saved", true);
