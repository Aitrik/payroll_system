import { TrendingUp } from "lucide-react";
import { Panel } from "@/shared/components/panel";
import { EmptyState } from "@/shared/components/states";
import { TrendChart } from "@/shared/components/trend-chart";
import { formatRupees, formatRupeesShort } from "@/shared/utils/format";
import { formatPeriod } from "@/shared/utils/period";
import { chartColors } from "@/themes/chart-colors";
import type { PayrollRun } from "../schemas/payroll.schemas";

const SERIES = [
  { key: "gross" as const, label: "Gross pay", color: chartColors.gross },
  { key: "net" as const, label: "Net pay", color: chartColors.net },
  { key: "deductions" as const, label: "Deductions", color: chartColors.deductions },
];

/** Up to twelve months of payroll. `runs` are newest first. */
export function PayrollTrend({ runs, className }: { runs: PayrollRun[]; className?: string }) {
  const data = runs
    .slice(0, 12)
    .reverse()
    .map((run) => ({
      label: formatPeriod(run.period, "short"),
      gross: run.totalGrossRupees,
      net: run.totalNetRupees,
      deductions: run.totalDeductionsRupees,
    }));
  return (
    <Panel title="Payroll cost trend" className={className}>
      {data.length < 2 ? (
        <EmptyState
          icon={TrendingUp}
          title="Not enough months yet"
          description="The trend appears after two months of payroll."
          className="py-16"
        />
      ) : (
        <TrendChart
          label="Payroll cost by month"
          data={data}
          series={SERIES}
          formatValue={formatRupees}
          formatAxis={formatRupeesShort}
        />
      )}
    </Panel>
  );
}
