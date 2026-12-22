interface ChartTooltipProps {
  title: string;
  rows: { key: string; name: string; value: string; color: string }[];
}

/** Hover box shared by the charts. Values lead; a color key names each series. */
export function ChartTooltip({ title, rows }: ChartTooltipProps) {
  return (
    <div className="rounded-md border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg">
      <p className="mb-1 text-popover-foreground/70">{title}</p>
      <ul className="space-y-0.5">
        {rows.map((r) => (
          <li key={r.key} className="flex items-center gap-2">
            <span
              aria-hidden
              className="h-0.5 w-3 shrink-0 rounded-full"
              style={{ backgroundColor: r.color }}
            />
            <span className="font-semibold tabular-nums sensitive-chart">{r.value}</span>
            {rows.length > 1 && <span className="text-popover-foreground/70">{r.name}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
