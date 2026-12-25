import { Button } from "@/shared/components/ui/button";
import { useSuggestedLeave } from "../hooks/use-payroll";
import type { PayrollRunDetail } from "../schemas/payroll.schemas";

/** Says when attendance and the draft don't agree. The draft only changes when someone saves it. */
export function AttendanceNotice({ run, onReview }: { run: PayrollRunDetail; onReview: () => void }) {
  const { data } = useSuggestedLeave(run);
  const daysNow = new Map(run.lines.map((l) => [l.id, l.unpaidLeaveDays ?? 0]));
  const different = data?.entries.filter((e) => e.days !== daysNow.get(e.lineId)).length ?? 0;
  if (different === 0) return null;
  return (
    <div role="status" className="bg-info-soft text-info flex flex-wrap items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm">
      <p className="min-w-0 flex-1 basis-64">
        Attendance shows different unpaid days for {different} {different === 1 ? "person" : "people"}. Nothing is taken off until you save it.
      </p>
      <Button variant="outline" size="sm" className="text-foreground" onClick={onReview}>
        Review unpaid leave
      </Button>
    </div>
  );
}
