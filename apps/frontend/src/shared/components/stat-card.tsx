import { ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Skeleton } from "./ui/skeleton";

interface StatCardProps {
  label: string;
  value: ReactNode;
  icon: LucideIcon;
  /** Percentage change, with what it is compared to. */
  change?: { percent: number; comparedTo: string };
  hint?: string;
  loading?: boolean;
}

export function StatCard({ label, value, icon: Icon, change, hint, loading }: StatCardProps) {
  // Rounded first, so the arrow always agrees with the number shown.
  const percent = change ? Number(change.percent.toFixed(1)) : 0;
  const ChangeIcon = percent === 0 ? Minus : percent < 0 ? ArrowDownRight : ArrowUpRight;
  return (
    <div className="bg-card min-w-0 rounded-xl border p-4 shadow-xs">
      <div className="flex items-center gap-2.5">
        <span className="bg-muted flex size-8 shrink-0 items-center justify-center rounded-lg border">
          <Icon className="size-4" aria-hidden />
        </span>
        <p className="text-muted-foreground truncate text-sm">{label}</p>
      </div>
      {loading ? (
        <Skeleton className="mt-3.5 h-7 w-28" />
      ) : (
        <p className="mt-3 truncate text-2xl font-semibold tracking-tight">{value}</p>
      )}
      <p className="text-muted-foreground mt-1 flex h-5 items-center gap-1 text-[13px]">
        {!loading && change && (
          <>
            <ChangeIcon className="size-3.5" aria-hidden />
            <span className="text-foreground font-medium tabular-nums">
              {percent > 0 ? "+" : ""}
              {percent.toFixed(1)}%
            </span>
            <span className="truncate">{change.comparedTo}</span>
          </>
        )}
        {!loading && !change && hint && <span className="truncate">{hint}</span>}
      </p>
    </div>
  );
}
