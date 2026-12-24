import { initials } from "@/shared/utils/format";
import { Avatar, AvatarFallback } from "./ui/avatar";

/** Avatar with a name and a second line, as used in tables and menus. */
export function Person({ name, detail }: { name: string; detail?: string | null }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Avatar className="size-8 shrink-0">
        <AvatarFallback className="border text-xs font-medium">{initials(name)}</AvatarFallback>
      </Avatar>
      <span className="min-w-0 text-left leading-tight">
        <span className="block truncate text-sm font-medium">{name}</span>
        {detail && <span className="text-muted-foreground block truncate text-[13px]">{detail}</span>}
      </span>
    </span>
  );
}
