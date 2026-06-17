import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type StatusBadgeProps = {
  status: string;
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const isActive = 
    status.toLowerCase() === "active" || 
    status.toLowerCase() === "true";
  const isInactive = 
    status.toLowerCase() === "inactive" || 
    status.toLowerCase() === "false";

  const bgClass = isActive 
    ? "bg-emerald-100 text-emerald-700 border-emerald-200" 
    : isInactive 
    ? "bg-rose-100 text-rose-700 border-rose-200"
    : "";

  return (
    <Badge className={cn(bgClass, "uppercase tracking-[0.08em]", "text-[10px] font-semibold")}>
      {status}
    </Badge>
  );
}
