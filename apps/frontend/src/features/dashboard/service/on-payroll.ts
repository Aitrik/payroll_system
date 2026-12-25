import type { Employee } from "@/features/employees";
import { todayIso } from "@/shared/utils/format";

/** Everyone who hasn't left. Someone who is leaving counts until their last working day. */
export const onPayroll = (employees: Employee[], today = todayIso()) =>
  employees.filter((e) => (e.dateOfLeaving ? e.dateOfLeaving >= today : e.status !== "terminated"));
