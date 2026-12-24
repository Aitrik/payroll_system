import type { ReactNode } from "react";
import { cn } from "@/shared/utils/cn";

interface PanelProps {
  title?: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** The standard bordered container for a block of content. */
export function Panel({ title, description, actions, className, children }: PanelProps) {
  return (
    <section className={cn("bg-card flex min-w-0 flex-col rounded-xl border p-4 shadow-xs", className)}>
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold">{title}</h2>
            {description && <p className="text-muted-foreground mt-0.5 text-[13px]">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      <div className="flex-1">{children}</div>
    </section>
  );
}
