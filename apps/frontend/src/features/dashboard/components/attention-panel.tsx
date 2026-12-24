import { ChevronRight, CircleCheck } from "lucide-react";
import { Link } from "react-router";
import { Panel } from "@/shared/components/panel";
import { EmptyState } from "@/shared/components/states";
import { Skeleton } from "@/shared/components/ui/skeleton";
import type { AttentionItem } from "../service/dashboard.service";

export function AttentionPanel({ items }: { items: AttentionItem[] | undefined }) {
  return (
    <Panel title="Needs attention">
      {!items ? (
        <Skeleton className="h-32 w-full" />
      ) : items.length === 0 ? (
        <EmptyState icon={CircleCheck} title="Nothing to fix" description="Payroll is ready and no renewals are due." />
      ) : (
        <ul className="-mx-2 divide-y">
          {items.map((item) => (
            <li key={item.title}>
              <Link
                to={item.to}
                className="hover:bg-accent focus-visible:ring-ring flex items-center gap-3 rounded-lg px-2 py-3 outline-none focus-visible:ring-2"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{item.title}</span>
                  <span className="text-muted-foreground block truncate text-[13px]">{item.detail}</span>
                </span>
                <ChevronRight className="text-muted-foreground size-4 shrink-0" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
