interface BarListProps {
  data: { label: string; value: number }[];
  formatValue?: (value: number) => string;
}

/** Ranked horizontal bars, for comparing categories such as departments. */
export function BarList({ data, formatValue = String }: BarListProps) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <ul className="space-y-3">
      {data.map((row) => (
        <li key={row.label}>
          <div className="mb-1 flex justify-between gap-3 text-[13px]">
            <span className="truncate">{row.label}</span>
            <span className="font-medium tabular-nums">{formatValue(row.value)}</span>
          </div>
          <div className="bg-muted h-2 rounded-r-sm" aria-hidden>
            <div className="h-full rounded-r-sm bg-(--chart-1)" style={{ width: `${(row.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
