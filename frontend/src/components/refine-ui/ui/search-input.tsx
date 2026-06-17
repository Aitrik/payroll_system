import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type SearchInputProps = React.ComponentProps<typeof Input> & {
  iconClassName?: string;
};

export function SearchInput({ className, iconClassName, ...props }: SearchInputProps) {
  return (
    <div className={cn("max-w-md relative rounded-lg border border-border bg-background/80 shadow-sm transition-colors focus-within:border-ring focus-within:ring-ring/30", className)}>
      <Search className={cn("pointer-events-none absolute left-3 top-1/2 h-4 w-4 text-muted-foreground -translate-y-1/2", iconClassName)} />
      <Input
        className="h-11 w-full border-0 bg-transparent py-1 pl-10 pr-3 text-sm shadow-none outline-none ring-offset-background placeholder:text-muted-foreground"
        {...props}
      />
    </div>
  );
}
