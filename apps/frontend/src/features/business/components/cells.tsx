import { Link } from "react-router";
import { StatusBadge } from "@/shared/components/status-badge";
import { cn } from "@/shared/utils/cn";
import { formatDate } from "@/shared/utils/format";
import { statusOf, type StatusOptions } from "../constants/business-options";
import { daysUntil, renewalState } from "../service/renewals";

export const Muted = ({ children }: { children: string | null | undefined }) => (
  <span className="text-muted-foreground">{children || "—"}</span>
);

export function Status({ options, value }: { options: StatusOptions; value: string }) {
  const { label, tone } = statusOf(options, value);
  return <StatusBadge tone={tone}>{label}</StatusBadge>;
}

/** A count that opens the matching list. */
export function CountLink({ count, to, label }: { count: number; to: string; label: string }) {
  if (count === 0) return "0";
  return (
    <Link
      to={to}
      aria-label={`${count} ${label}`}
      className="focus-visible:ring-ring rounded underline underline-offset-3 outline-none focus-visible:ring-2"
    >
      {count}
    </Link>
  );
}

/** A renewal date, with the days left once it gets close. */
export function RenewalDate({ date, autoRenew = false, ignore = false }: { date: string | null; autoRenew?: boolean; ignore?: boolean }) {
  const state = ignore ? "ok" : renewalState(date, autoRenew);
  if (!date || state === "ok") return formatDate(date);
  const days = daysUntil(date);
  const note = days < 0 ? `${-days} ${days === -1 ? "day" : "days"} ago` : days === 0 ? "today" : `in ${days} ${days === 1 ? "day" : "days"}`;
  return (
    <span className="block">
      {formatDate(date)}
      <span className={cn("block text-[13px] font-medium", state === "overdue" ? "text-destructive" : "text-warning")}>{note}</span>
    </span>
  );
}
