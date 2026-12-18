"use client";

import { useMemo, useState } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useFormatters } from "@/lib/use-formatters";
import { timeWeightedReturn } from "@/services/performance.calc";

interface PriceDataPoint {
  date: string;
  close: number;
  open?: number;
  high?: number;
  low?: number;
  // Points may carry extra numeric fields for `extraLines`, keyed by dataKey.
}

/** An additional series drawn over the main one (e.g. invested capital). */
export interface ChartLine {
  dataKey: string;
  name: string;
  color: string;
  dashed?: boolean;
}

interface PriceChartProps {
  data: PriceDataPoint[];
  avgPrice?: number;
  className?: string;
  showTimeframes?: boolean;
  /** Name of the main series in the tooltip and legend. */
  seriesLabel?: string;
  /** Extra series sharing the same axis; a legend is shown when present. */
  extraLines?: ChartLine[];
  /**
   * Key of a cumulative net-contributions field on each point. When set, the
   * header shows market profit (value change minus money added) and the
   * time-weighted return for the visible range, instead of the raw change.
   */
  contributionsKey?: string;
  /**
   * Visual variant. "onDark" brightens axis labels and grid lines for use on
   * the dark hero gradient, where the default muted-foreground gray is too low
   * contrast to read. Defaults to "default" for use on regular card surfaces.
   */
  variant?: "default" | "onDark";
}

type Timeframe = "1W" | "1M" | "3M" | "6M" | "YTD" | "1Y" | "2Y" | "ALL";

const TIMEFRAME_DAYS: Record<Timeframe, number | null> = {
  "1W": 7,
  "1M": 30,
  "3M": 90,
  "6M": 180,
  YTD: -1,
  "1Y": 365,
  "2Y": 730,
  ALL: null,
};

const TIMEFRAME_LABEL: Record<Timeframe, string> = {
  "1W": "1 week",
  "1M": "1 month",
  "3M": "3 months",
  "6M": "6 months",
  YTD: "Year to date",
  "1Y": "1 year",
  "2Y": "2 years",
  ALL: "All time",
};

export function PriceChart({
  data,
  avgPrice,
  className,
  showTimeframes = true,
  seriesLabel = "Price",
  extraLines,
  contributionsKey,
  variant = "default",
}: PriceChartProps) {
  const { formatCurrency, formatPercent, intlLocale } = useFormatters();
  const [timeframe, setTimeframe] = useState<Timeframe>("YTD");

  // On the hero gradient the default muted gray is hard to read, so brighten
  // the axis ticks and grid lines with a semi-transparent white instead.
  const onDark = variant === "onDark";
  const tick = onDark
    ? { fontSize: 11, fill: "rgba(255, 255, 255, 0.85)" }
    : { fontSize: 11 };
  const axisClassName = onDark ? undefined : "text-muted-foreground";

  const filteredData = useMemo(() => {
    const days = TIMEFRAME_DAYS[timeframe];
    if (days === null) return data;

    let cutoffStr: string;
    if (timeframe === "YTD") {
      cutoffStr = `${new Date().getFullYear()}-01-01`;
    } else {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - days);
      cutoffStr = cutoffDate.toISOString().split("T")[0];
    }

    return data.filter((d) => d.date >= cutoffStr);
  }, [data, timeframe]);

  const { minPrice, maxPrice, priceChange, priceChangePercent } = useMemo(() => {
    if (filteredData.length === 0) {
      return { minPrice: 0, maxPrice: 100, priceChange: 0, priceChangePercent: 0 };
    }

    // The axis must fit every drawn series, not only the main one.
    const prices = filteredData.map((d) => d.close);
    for (const line of extraLines ?? []) {
      for (const d of filteredData) {
        const v = (d as unknown as Record<string, unknown>)[line.dataKey];
        if (typeof v === "number") prices.push(v);
      }
    }
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const padding = (max - min) * 0.1;

    const firstPrice = filteredData[0].close;
    const lastPrice = filteredData[filteredData.length - 1].close;
    let change = lastPrice - firstPrice;
    let changePercent = firstPrice > 0 ? (change / firstPrice) * 100 : 0;

    if (contributionsKey) {
      // Measured from the last point before the window (zero before the
      // first one), as the performance card does, so the numbers agree.
      const contributed = (d: PriceDataPoint) => {
        const v = (d as unknown as Record<string, unknown>)[contributionsKey];
        return typeof v === "number" ? v : 0;
      };
      const anchor = data[data.length - filteredData.length - 1];
      const startValue = anchor?.close ?? 0;
      const startContributed = anchor ? contributed(anchor) : 0;
      const points = filteredData.map((d, i) => ({
        close: d.close,
        flow: contributed(d) - (i === 0 ? startContributed : contributed(filteredData[i - 1])),
      }));
      const endContributed = contributed(filteredData[filteredData.length - 1]);
      change = lastPrice - startValue - (endContributed - startContributed);
      changePercent = (timeWeightedReturn(points, startValue) ?? 0) * 100;
    }

    return {
      minPrice: Math.max(0, min - padding),
      maxPrice: max + padding,
      priceChange: change,
      priceChangePercent: changePercent,
    };
  }, [data, filteredData, extraLines, contributionsKey]);

  const isPositive = priceChange >= 0;
  const mainColor = isPositive ? "hsl(142, 76%, 36%)" : "hsl(0, 84%, 60%)";

  if (data.length === 0) {
    return (
      <div
        className={cn(
          "flex items-center justify-center h-64 bg-muted/30 rounded-lg",
          className
        )}
      >
        <p className="text-muted-foreground">No price data available</p>
      </div>
    );
  }

  return (
    <div className={cn("space-y-4", className)}>
      {showTimeframes && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "text-lg font-semibold sensitive-amount",
                isPositive ? "text-green-600" : "text-red-600"
              )}
            >
              {isPositive ? "+" : ""}
              {formatCurrency(priceChange)}
            </span>
            <span
              className={cn(
                "text-sm",
                isPositive ? "text-green-600" : "text-red-600"
              )}
            >
              ({formatPercent(priceChangePercent / 100)})
            </span>
          </div>
          <div role="group" aria-label="Timeframe" className="flex gap-1">
            {(Object.keys(TIMEFRAME_DAYS) as Timeframe[]).map((tf) => (
              <Button
                key={tf}
                variant={timeframe === tf ? "secondary" : "ghost"}
                size="sm"
                aria-label={TIMEFRAME_LABEL[tf]}
                aria-pressed={timeframe === tf}
                className="h-7 px-2 text-xs"
                onClick={() => setTimeframe(tf)}
              >
                {tf}
              </Button>
            ))}
          </div>
        </div>
      )}

      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <LineChart
            data={filteredData}
            margin={{ top: 5, right: 5, left: 5, bottom: 5 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              className={onDark ? undefined : "stroke-muted"}
              stroke={onDark ? "rgba(255, 255, 255, 0.18)" : undefined}
            />
            <XAxis
              dataKey="date"
              tickFormatter={(date) => {
                const d = new Date(date);
                return d.toLocaleDateString(intlLocale, {
                  month: "short",
                  day: "numeric",
                });
              }}
              tick={tick}
              tickLine={false}
              axisLine={false}
              interval="preserveStartEnd"
              className={axisClassName}
            />
            <YAxis
              domain={[minPrice, maxPrice]}
              tickFormatter={(value) =>
                value.toLocaleString(intlLocale, {
                  minimumFractionDigits: 0,
                  maximumFractionDigits: 2,
                })
              }
              tick={tick}
              tickLine={false}
              axisLine={false}
              width={60}
              className={cn(axisClassName, "sensitive-chart")}
            />
            <Tooltip
              wrapperClassName="sensitive-chart"
              formatter={(value, name) => [formatCurrency(Number(value)), name]}
              labelFormatter={(date) =>
                new Date(date).toLocaleDateString(intlLocale, {
                  weekday: "short",
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                })
              }
              contentStyle={{
                backgroundColor: "hsl(var(--popover))",
                border: "1px solid hsl(var(--border))",
                borderRadius: "8px",
              }}
            />
            {avgPrice !== undefined && (
              <ReferenceLine
                y={avgPrice}
                stroke="hsl(var(--muted-foreground))"
                strokeDasharray="5 5"
                label={{
                  value: `Avg: ${formatCurrency(avgPrice)}`,
                  position: "right",
                  fontSize: 10,
                  fill: "hsl(var(--muted-foreground))",
                  className: "sensitive-chart",
                }}
              />
            )}
            {extraLines?.map((line) => (
              <Line
                key={line.dataKey}
                type="monotone"
                dataKey={line.dataKey}
                name={line.name}
                stroke={line.color}
                strokeWidth={1.5}
                strokeDasharray={line.dashed ? "4 4" : undefined}
                dot={false}
                activeDot={{ r: 3 }}
              />
            ))}
            <Line
              type="monotone"
              dataKey="close"
              name={seriesLabel}
              stroke={mainColor}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {extraLines && extraLines.length > 0 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {[{ dataKey: "close", name: seriesLabel, color: mainColor, dashed: false }, ...extraLines].map(
            (line) => (
              <li key={line.dataKey} className="flex items-center gap-1.5">
                <svg width="16" height="4" aria-hidden="true">
                  <line
                    x1="0"
                    y1="2"
                    x2="16"
                    y2="2"
                    stroke={line.color}
                    strokeWidth={2}
                    strokeDasharray={line.dashed ? "4 3" : undefined}
                  />
                </svg>
                {line.name}
              </li>
            )
          )}
        </ul>
      )}
    </div>
  );
}
