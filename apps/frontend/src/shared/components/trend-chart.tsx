import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipProps } from "recharts";
import { chartColors } from "@/themes/chart-colors";

interface Series<K extends string> {
  key: K;
  label: string;
  color: string;
}

interface TrendChartProps<K extends string> {
  /** Describes the chart to screen readers, which get the same numbers as a table. */
  label: string;
  data: ({ label: string } & Record<K, number>)[];
  series: Series<K>[];
  formatValue: (value: number) => string;
  formatAxis: (value: number) => string;
}

export function TrendChart<K extends string>({ label, data, series, formatValue, formatAxis }: TrendChartProps<K>) {
  return (
    <figure className="flex h-full flex-col">
      <Legend series={series} />
      <div className="relative min-h-64 flex-1" aria-hidden>
        {/* Taken out of the flow, so the chart can shrink again with its panel. */}
        <div className="absolute inset-0">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke={chartColors.grid} />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tickMargin={10}
              padding={{ left: 24, right: 24 }}
              tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            />
            <YAxis
              width={56}
              tickLine={false}
              axisLine={false}
              tickFormatter={formatAxis}
              tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            />
            <Tooltip
              cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }}
              content={<ChartTooltip formatValue={formatValue} />}
              isAnimationActive={false}
            />
            {series.map((s) => (
              <Line
                key={s.key}
                dataKey={s.key}
                name={s.label}
                type="linear"
                stroke={s.color}
                strokeWidth={2}
                dot={{ r: 4, fill: s.color, stroke: "var(--card)", strokeWidth: 2 }}
                activeDot={{ r: 5, stroke: "var(--card)", strokeWidth: 2 }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
        </div>
      </div>
      <table className="sr-only">
        <caption>{label}</caption>
        <thead>
          <tr>
            <th>Month</th>
            {series.map((s) => (
              <th key={s.key}>{s.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr key={row.label}>
              <th>{row.label}</th>
              {series.map((s) => (
                <td key={s.key}>{formatValue(row[s.key])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

function Legend({ series }: { series: Series<string>[] }) {
  return (
    <ul aria-hidden className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: s.color }} />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

function ChartTooltip({ active, payload, label, formatValue }: TooltipProps<number, string> & { formatValue: (v: number) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-popover min-w-44 rounded-lg border p-3 text-[13px] shadow-md">
      <p className="mb-2 font-semibold">{label}</p>
      <ul className="space-y-1.5">
        {payload.map((item) => (
          <li key={item.name} className="flex items-center gap-2">
            <span className="size-2.5 rounded-sm" style={{ background: item.color }} />
            <span className="text-muted-foreground">{item.name}</span>
            <span className="ml-auto pl-3 font-medium tabular-nums">{formatValue(item.value ?? 0)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
