import { ArrowDownRight, ArrowUpRight, ChevronRight, Minus, type LucideIcon } from "lucide-react";
import type { CSSProperties, ElementType, ReactNode } from "react";
import { Link } from "react-router";
import { cn } from "@/shared/utils/cn";
import { statColors } from "@/themes/chart-colors";
import { Skeleton } from "./ui/skeleton";

interface StatCardProps {
  label: string;
  value: ReactNode;
  icon: LucideIcon;
  color: keyof typeof statColors;
  /** Percentage change, with what it is compared to. */
  change?: { percent: number; comparedTo: string };
  hint?: string;
  loading?: boolean;
  /** The page this figure comes from. Makes the whole card a link. */
  to?: string;
}

export function StatCard({ label, value, icon: Icon, color, change, hint, loading, to }: StatCardProps) {
  // Rounded first, so the arrow always agrees with the number shown.
  const percent = change ? Number(change.percent.toFixed(1)) : 0;
  const ChangeIcon = percent === 0 ? Minus : percent < 0 ? ArrowDownRight : ArrowUpRight;
  const Card = (to ? Link : "div") as ElementType;
  return (
    <Card
      {...(to && { to })}
      style={{ "--tone": statColors[color] } as CSSProperties}
      className={cn(
        "min-w-0 rounded-xl border border-[color-mix(in_oklab,var(--tone)_35%,var(--card))] bg-[color-mix(in_oklab,var(--tone)_10%,var(--card))] p-4 shadow-xs",
        to && "group focus-visible:ring-ring outline-none transition-colors hover:border-(--tone) focus-visible:ring-2",
      )}
    >
      <div className="flex items-center gap-2.5">
        <span className="text-card flex size-8 shrink-0 items-center justify-center rounded-lg bg-(--tone)">
          <Icon className="size-4" aria-hidden />
        </span>
        <p className="text-muted-foreground truncate text-sm">{label}</p>
        {to && <ChevronRight className="text-muted-foreground ml-auto size-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />}
      </div>
      {loading ? (
        <Skeleton className="mt-3.5 h-7 w-28" />
      ) : (
        <p className="mt-3 truncate text-2xl font-semibold tracking-tight">{value}</p>
      )}
      {(change || hint) && (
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
      )}
    </Card>
  );
}
