import { todayIso } from "@/shared/utils/format";
import type { Project } from "../schemas/business.schemas";

export const RENEWAL_NOTICE_DAYS = 30;

/** Days from today to a YYYY-MM-DD date; negative when it has passed. */
export const daysUntil = (date: string, today = todayIso()) => Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);

/** "soon" is within 30 days. A domain that renews itself only matters once its date has passed. */
export function renewalState(date: string | null, autoRenew = false, today = todayIso()): "overdue" | "soon" | "ok" {
  if (!date) return "ok";
  const days = daysUntil(date, today);
  if (days < 0) return "overdue";
  return days <= RENEWAL_NOTICE_DAYS && !autoRenew ? "soon" : "ok";
}

/** Finished projects are never late. */
export const projectDue = (project: Pick<Project, "status" | "dueDate">, today = todayIso()) =>
  project.status === "completed" ? "ok" : renewalState(project.dueDate, false, today);
