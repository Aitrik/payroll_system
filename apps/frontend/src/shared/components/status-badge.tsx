import type { VariantProps } from "class-variance-authority";
import type { ReactNode } from "react";
import { Badge, type badgeVariants } from "./ui/badge";

export type Tone = Extract<
  VariantProps<typeof badgeVariants>["variant"],
  "success" | "warning" | "danger" | "info" | "secondary"
>;

/** A state with a dot and a label, so it never relies on colour alone. */
export function StatusBadge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <Badge variant={tone}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {children}
    </Badge>
  );
}
