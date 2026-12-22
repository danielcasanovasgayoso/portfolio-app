"use client";

import { useId, useMemo, useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useTranslations } from "next-intl";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/utils";
import { useFormatters } from "@/lib/use-formatters";
import { gainTextClass } from "@/lib/formatters";
import {
  formatAxisDate,
  formatAxisValue,
  niceScale,
  timeTicks,
  toTime,
  windowSeries,
} from "@/lib/chart-scale";
import { timeWeightedReturn } from "@/services/performance.calc";
import { ChartTooltip } from "./ChartTooltip";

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
   * The series only has points on the days it changes and keeps its value in
   * between, like a cash balance. Drawn as steps instead of sloped lines.
   */
  step?: boolean;
}

const TIMEFRAMES = ["1W", "1M", "3M", "6M", "YTD", "1Y", "2Y", "ALL"] as const;
type Timeframe = (typeof TIMEFRAMES)[number];

const TIMEFRAME_DAYS: Record<Exclude<Timeframe, "YTD" | "ALL">, number> = {
  "1W": 7,
  "1M": 30,
  "3M": 90,
  "6M": 180,
  "1Y": 365,
  "2Y": 730,
};

/** First date of a timeframe, or null for the whole series. */
function timeframeStart(timeframe: Timeframe): string | null {
  if (timeframe === "ALL") return null;
  if (timeframe === "YTD") return `${new Date().getFullYear()}-01-01`;
  const start = new Date();
  start.setDate(start.getDate() - TIMEFRAME_DAYS[timeframe]);
  return start.toISOString().split("T")[0];
}

const numberAt = (point: PriceDataPoint, key: string): number | null => {
  const v = (point as unknown as Record<string, unknown>)[key];
  return typeof v === "number" ? v : null;
};

const AXIS_TICK = { fontSize: 11, fill: "var(--muted-foreground)" };

export function PriceChart({
  data,
  avgPrice,
  className,
  showTimeframes = true,
  seriesLabel,
  extraLines,
  contributionsKey,
  step = false,
}: PriceChartProps) {
  const { formatCurrency, formatPercent, intlLocale } = useFormatters();
  const t = useTranslations("chart");
  const gradientId = useId();
  const [timeframe, setTimeframe] = useState<Timeframe>("YTD");
  const mainLabel = seriesLabel ?? t("value");

  const visible = useMemo(
    () =>
      windowSeries(data, showTimeframes ? timeframeStart(timeframe) : null, {
        step,
        today: new Date().toISOString().split("T")[0],
      }),
    [data, timeframe, step, showTimeframes]
  );

  const { change, changePercent } = useMemo(() => {
    if (visible.length === 0) return { change: 0, changePercent: 0 };
    const first = visible[0].close;
    const last = visible[visible.length - 1].close;

    if (contributionsKey) {
      // Measured from the last point before the window (zero before the
      // first one), as the performance card does, so the numbers agree.
      const contributed = (d: PriceDataPoint) => numberAt(d, contributionsKey) ?? 0;
      const anchor = data[data.length - visible.length - 1];
      const startValue = anchor?.close ?? 0;
      const startContributed = anchor ? contributed(anchor) : 0;
      const points = visible.map((d, i) => ({
        close: d.close,
        flow: contributed(d) - (i === 0 ? startContributed : contributed(visible[i - 1])),
      }));
      const endContributed = contributed(visible[visible.length - 1]);
      return {
        change: last - startValue - (endContributed - startContributed),
        changePercent: timeWeightedReturn(points, startValue) ?? 0,
      };
    }

    return { change: last - first, changePercent: first > 0 ? (last - first) / first : 0 };
  }, [data, visible, contributionsKey]);

  const { points, scale, range, xTicks } = useMemo(() => {
    const points = visible.map((d) => ({ ...d, time: toTime(d.date) }));
    // The axis must fit every drawn series, not only the main one.
    const values = visible.flatMap((d) => [
      d.close,
      ...(extraLines ?? []).map((l) => numberAt(d, l.dataKey)).filter((v) => v !== null),
    ]);
    const range: [number, number] = [points[0]?.time ?? 0, points[points.length - 1]?.time ?? 0];
    return {
      points,
      scale: niceScale(
        values.reduce((a, b) => Math.min(a, b), Infinity),
        values.reduce((a, b) => Math.max(a, b), -Infinity)
      ),
      range,
      xTicks: timeTicks(range[0], range[1]),
    };
  }, [visible, extraLines]);

  if (data.length === 0) {
    return (
      <div className={cn("flex h-64 items-center justify-center rounded-lg bg-muted", className)}>
        <p className="text-sm text-muted-foreground">{t("noData")}</p>
      </div>
    );
  }

  const mainColor = change >= 0 ? "var(--gain)" : "var(--loss)";
  const curve = step ? "stepAfter" : "linear";
  const series = [
    { dataKey: "close", name: mainLabel, color: mainColor, dashed: false },
    ...(extraLines ?? []),
  ];

  return (
    <div className={cn("space-y-4", className)}>
      {showTimeframes && (
        <div className="space-y-3">
          <p className={cn("flex flex-wrap items-baseline gap-x-2", gainTextClass(change))}>
            <span className="text-lg font-semibold tabular-nums sensitive-amount">
              {change > 0 ? "+" : ""}
              {formatCurrency(change)}
            </span>
            <span className="text-sm font-medium tabular-nums">
              {formatPercent(changePercent)}
            </span>
          </p>
          <Segmented
            label={t("timeframe")}
            value={timeframe}
            onChange={setTimeframe}
            options={TIMEFRAMES.map((tf) => ({
              value: tf,
              label: t(`short.${tf}`),
              ariaLabel: t(`long.${tf}`),
            }))}
            className="sm:max-w-md"
          />
        </div>
      )}

      {points.length < 2 ? (
        <div className="flex h-64 items-center justify-center">
          <p className="text-sm text-muted-foreground">{t("noDataInRange")}</p>
        </div>
      ) : (
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <ComposedChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" style={{ stopColor: mainColor, stopOpacity: 0.2 }} />
                  <stop offset="100%" style={{ stopColor: mainColor, stopOpacity: 0 }} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="time"
                type="number"
                scale="time"
                domain={range}
                ticks={xTicks}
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
                  const point = payload?.[0]?.payload as PriceDataPoint | undefined;
                  if (!active || !point) return null;
                  return (
                    <ChartTooltip
                      title={new Date(toTime(point.date)).toLocaleDateString(intlLocale, {
                        weekday: "short",
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                        timeZone: "UTC",
                      })}
                      rows={series.flatMap((s) => {
                        const value = numberAt(point, s.dataKey);
                        return value === null
                          ? []
                          : [{ key: s.dataKey, name: s.name, color: s.color, value: formatCurrency(value) }];
                      })}
                    />
                  );
                }}
              />
              <Area
                type={curve}
                dataKey="close"
                stroke={mainColor}
                strokeWidth={2}
                strokeLinejoin="round"
                fill={`url(#${gradientId})`}
                dot={false}
                activeDot={{ r: 4, strokeWidth: 0, fill: mainColor }}
                isAnimationActive={false}
              />
              {extraLines?.map((line) => (
                <Line
                  key={line.dataKey}
                  type="linear"
                  dataKey={line.dataKey}
                  stroke={line.color}
                  strokeWidth={1.5}
                  strokeDasharray={line.dashed ? "4 4" : undefined}
                  dot={false}
                  activeDot={{ r: 3 }}
                  isAnimationActive={false}
                />
              ))}
              {avgPrice !== undefined && (
                <ReferenceLine
                  y={avgPrice}
                  stroke="var(--muted-foreground)"
                  strokeWidth={1.5}
                  strokeDasharray="6 4"
                  label={{
                    value: t("averagePrice", { price: formatCurrency(avgPrice) }),
                    position: "insideBottomRight",
                    fontSize: 11,
                    fill: "var(--foreground)",
                    className: "sensitive-chart",
                  }}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}

      {extraLines && extraLines.length > 0 && <ChartLegend series={series} />}
    </div>
  );
}

/** Line keys with their names; needed as soon as there are two series. */
export function ChartLegend({
  series,
}: {
  series: { dataKey: string; name: string; color: string; dashed?: boolean }[];
}) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {series.map((line) => (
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
      ))}
    </ul>
  );
}
