"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartLegend } from "@/components/charts/PriceChart";
import { ChartTooltip } from "@/components/charts/ChartTooltip";
import { useFormatters } from "@/lib/use-formatters";
import {
  formatAxisDate,
  formatAxisValue,
  niceScale,
  timeTicks,
  toTime,
} from "@/lib/chart-scale";

export interface RealEstateChartPoint {
  date: string;
  balance: number | null;
  marketValue: number | null;
  equity: number | null;
  isValuation?: boolean; // true on real (user-entered) valuation dates
}

interface DotProps {
  cx?: number;
  cy?: number;
  payload?: RealEstateChartPoint;
}

const COLORS = {
  marketValue: "var(--series-real-estate)",
  balance: "var(--series-wallet)",
  equity: "var(--series-investments)",
} as const;

const AXIS_TICK = { fontSize: 11, fill: "var(--muted-foreground)" };

/** Renders a marker only on real valuation dates; interpolated points stay dotless. */
function ValuationDot({ cx, cy, payload }: DotProps) {
  if (!payload?.isValuation || cx === undefined || cy === undefined) {
    return <g />;
  }
  return (
    <circle
      cx={cx}
      cy={cy}
      r={4}
      fill={COLORS.marketValue}
      stroke="var(--card)"
      strokeWidth={2}
    />
  );
}

interface RealEstateChartProps {
  data: RealEstateChartPoint[];
  labels: { balance: string; marketValue: string; equity: string };
}

export function RealEstateChart({ data, labels }: RealEstateChartProps) {
  const { formatCurrency, intlLocale } = useFormatters();
  if (data.length === 0) {
    return null;
  }

  // Without a mortgage the balance is always null: leave the series out.
  const series = (["marketValue", "balance", "equity"] as const)
    .filter((key) => data.some((d) => d[key] !== null))
    .map((key) => ({ dataKey: key, name: labels[key], color: COLORS[key] }));

  const points = data.map((d) => ({ ...d, time: toTime(d.date) }));
  const values = data.flatMap((d) =>
    series.map((s) => d[s.dataKey]).filter((v) => v !== null)
  );
  const scale = niceScale(Math.min(0, ...values), Math.max(...values));
  const range: [number, number] = [points[0].time, points[points.length - 1].time];

  return (
    <div className="space-y-4">
      <ResponsiveContainer width="100%" height={280}>
        <LineChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="time"
            type="number"
            scale="time"
            domain={range}
            ticks={timeTicks(range[0], range[1])}
            tickFormatter={(time: number) => formatAxisDate(time, range, intlLocale)}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
          />
          <YAxis
            domain={scale.domain}
            ticks={scale.ticks}
            tickFormatter={(value: number) => formatAxisValue(value, scale, intlLocale)}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            width="auto"
            className="sensitive-chart"
          />
          <Tooltip
            cursor={{ stroke: "var(--muted-foreground)", strokeWidth: 1 }}
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload as RealEstateChartPoint | undefined;
              if (!active || !point) return null;
              return (
                <ChartTooltip
                  title={new Date(toTime(point.date)).toLocaleDateString(intlLocale, {
                    month: "long",
                    year: "numeric",
                    timeZone: "UTC",
                  })}
                  rows={series.flatMap((s) => {
                    const value = point[s.dataKey];
                    return value === null
                      ? []
                      : [{ key: s.dataKey, name: s.name, color: s.color, value: formatCurrency(value) }];
                  })}
                />
              );
            }}
          />
          {series.map((s) => (
            <Line
              key={s.dataKey}
              type="linear"
              dataKey={s.dataKey}
              stroke={s.color}
              strokeWidth={2}
              dot={s.dataKey === "marketValue" ? <ValuationDot /> : false}
              activeDot={{ r: 4, strokeWidth: 0 }}
              connectNulls
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
      <ChartLegend series={series} />
    </div>
  );
}
