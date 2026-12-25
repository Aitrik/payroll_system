import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { addMonths, formatPeriod } from "@/shared/utils/period";

function Stepper({ previous, next, onPrevious, onNext, children }: { previous: string; next: string; onPrevious: () => void; onNext: () => void; children: ReactNode }) {
  return (
    <div className="flex items-center gap-1">
      <Button variant="outline" size="icon-sm" aria-label={previous} onClick={onPrevious}>
        <ChevronLeft />
      </Button>
      {children}
      <Button variant="outline" size="icon-sm" aria-label={next} onClick={onNext}>
        <ChevronRight />
      </Button>
    </div>
  );
}

export function MonthPicker({ value, onChange }: { value: string; onChange: (period: string) => void }) {
  return (
    <Stepper previous="Previous month" next="Next month" onPrevious={() => onChange(addMonths(value, -1))} onNext={() => onChange(addMonths(value, 1))}>
      <span className="min-w-36 text-center text-sm font-medium" aria-live="polite">
        {formatPeriod(value)}
      </span>
    </Stepper>
  );
}

const shift = (date: string, days: number) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);

export function DayPicker({ value, onChange }: { value: string; onChange: (date: string) => void }) {
  return (
    <Stepper previous="Previous day" next="Next day" onPrevious={() => onChange(shift(value, -1))} onNext={() => onChange(shift(value, 1))}>
      <Input type="date" aria-label="Date" className="h-8 w-38" value={value} onChange={(e) => e.target.value && onChange(e.target.value)} />
    </Stepper>
  );
}
