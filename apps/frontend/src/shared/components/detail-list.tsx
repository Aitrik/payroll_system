import type { ReactNode } from "react";

/** Read-only label and value pairs. Empty values show a dash. */
export function DetailList({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-muted-foreground text-[13px]">{item.label}</dt>
          <dd className="mt-0.5 text-sm font-medium break-words">{item.value || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
