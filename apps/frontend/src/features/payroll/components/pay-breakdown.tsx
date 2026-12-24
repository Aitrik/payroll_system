import { useState } from "react";
import { DonutChart } from "@/shared/components/donut-chart";
import { Panel } from "@/shared/components/panel";
import { SegmentedControl } from "@/shared/components/segmented-control";
import { EmptyState } from "@/shared/components/states";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { formatRupees } from "@/shared/utils/format";
import type { PayrollRunDetail } from "../schemas/payroll.schemas";
import { componentTotals } from "../service/payroll.service";

const VIEWS = [
  { value: "earning", label: "Earnings" },
  { value: "deduction", label: "Deductions" },
] as const;

export function PayBreakdown({ run }: { run: PayrollRunDetail | undefined }) {
  const [view, setView] = useState<(typeof VIEWS)[number]["value"]>("earning");
  const data = run && componentTotals(run, view);
  return (
    <Panel
      title="Pay breakdown"
      actions={<SegmentedControl label="Breakdown" value={view} onChange={setView} options={VIEWS} />}
    >
      {!data ? (
        <Skeleton className="mx-auto size-44 rounded-full" />
      ) : data.length === 0 ? (
        <EmptyState title={view === "deduction" ? "No deductions this month" : "Nothing was paid"} />
      ) : (
        <DonutChart totalLabel={view === "earning" ? "Gross pay" : "Deductions"} data={data} formatValue={formatRupees} />
      )}
    </Panel>
  );
}
