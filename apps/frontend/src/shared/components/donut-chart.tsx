import { useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { categoryColors, otherColor } from "@/themes/chart-colors";
import { cn } from "@/shared/utils/cn";

interface Slice {
  key: string;
  label: string;
  value: number;
}

interface DonutChartProps {
  totalLabel: string;
  /** In a stable order: each position keeps its colour. */
  data: Slice[];
  formatValue: (value: number) => string;
}

/** Shares of a whole. After five slices the rest is added up as "Other". */
export function DonutChart({ totalLabel, data, formatValue }: DonutChartProps) {
  const [active, setActive] = useState<string | null>(null);

  const shown = data.slice(0, categoryColors.length);
  const rest = data.slice(categoryColors.length).reduce((sum, slice) => sum + slice.value, 0);
  const slices = [
    ...shown.map((slice, i) => ({ ...slice, color: categoryColors[i] as string })),
    ...(rest > 0 ? [{ key: "__other__", label: "Other", value: rest, color: otherColor }] : []),
  ];
  const total = data.reduce((sum, slice) => sum + slice.value, 0);
  const current = slices.find((slice) => slice.key === active);

  return (
    <div className="flex flex-col gap-4">
      <div className="relative mx-auto size-44" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={slices}
              dataKey="value"
              nameKey="label"
              innerRadius="80%"
              outerRadius="100%"
              startAngle={90}
              endAngle={-270}
              stroke="var(--card)"
              strokeWidth={slices.length > 1 ? 3 : 0}
              isAnimationActive={false}
              onMouseEnter={(slice: Slice) => setActive(slice.key)}
              onMouseLeave={() => setActive(null)}
            >
              {slices.map((slice) => (
                <Cell key={slice.key} fill={slice.color} opacity={active && active !== slice.key ? 0.35 : 1} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          <span className="text-muted-foreground line-clamp-2 text-xs">{current?.label ?? totalLabel}</span>
          <span className="text-lg font-semibold tracking-tight">{formatValue(current?.value ?? total)}</span>
        </div>
      </div>
      <ul className="space-y-2 text-[13px]">
        {slices.map((slice) => (
          <li
            key={slice.key}
            onMouseEnter={() => setActive(slice.key)}
            onMouseLeave={() => setActive(null)}
            className={cn("flex items-center gap-2 transition-opacity", active && active !== slice.key && "opacity-50")}
          >
            <span className="size-2.5 shrink-0 rounded-sm" style={{ background: slice.color }} aria-hidden />
            <span className="truncate">{slice.label}</span>
            <span className="ml-auto font-medium tabular-nums">{formatValue(slice.value)}</span>
            <span className="text-muted-foreground w-9 text-right tabular-nums">
              {total > 0 ? Math.round((slice.value / total) * 100) : 0}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
