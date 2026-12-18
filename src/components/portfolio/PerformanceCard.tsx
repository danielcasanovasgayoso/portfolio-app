"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useFormatters } from "@/lib/use-formatters";
import type { PeriodPerformance, PerformancePeriod } from "@/services/performance.calc";

interface PerformanceCardProps {
  /** Metrics per period, as returned by getPortfolioPerformance. */
  periods: PeriodPerformance[];
  /** Benchmark display name, or null when it could not be loaded. */
  benchmarkName: string | null;
}

const PERIOD_LABEL_KEY: Record<PerformancePeriod, "periodYTD" | "period1Y" | "periodALL"> = {
  YTD: "periodYTD",
  "1Y": "period1Y",
  ALL: "periodALL",
};

function toneClass(value: number | null): string {
  if (value === null || value === 0) return "";
  return value > 0
    ? "text-emerald-600 dark:text-emerald-400"
    : "text-red-600 dark:text-red-400";
}

/**
 * Return metrics of the investments portfolio for a chosen period: profit,
 * time-weighted and money-weighted returns, and the benchmark over the same
 * dates.
 */
export function PerformanceCard({ periods, benchmarkName }: PerformanceCardProps) {
  const t = useTranslations("portfolioChart");
  const { formatCurrency, formatPercent, formatDate } = useFormatters();
  const [selected, setSelected] = useState<PerformancePeriod>(
    periods.find((p) => p.period === "YTD")?.period ?? periods[0]?.period ?? "ALL"
  );

  const current = periods.find((p) => p.period === selected);
  if (!current) return null;

  const rate = (value: number | null) =>
    value === null
      ? "—"
      : `${formatPercent(value)}${current.annualized ? ` ${t("perYear")}` : ""}`;

  const rows: { label: string; hint: string; value: string; tone: string; sensitive?: boolean }[] = [
    {
      label: t("profit"),
      hint: t("profitHint"),
      value: `${current.profit > 0 ? "+" : ""}${formatCurrency(current.profit)}`,
      tone: toneClass(current.profit),
      sensitive: true,
    },
    {
      label: t("netContributions"),
      hint: t("range", {
        from: formatDate(current.startDate),
        to: formatDate(current.endDate),
      }),
      value: formatCurrency(current.netFlows),
      tone: "",
      sensitive: true,
    },
    {
      label: t("twr"),
      hint: t("twrHint"),
      value: rate(current.twr),
      tone: toneClass(current.twr),
    },
    {
      label: t("mwr"),
      hint: t("mwrHint"),
      value: rate(current.mwr),
      tone: toneClass(current.mwr),
    },
  ];
  if (benchmarkName && current.benchmark !== null) {
    rows.push({
      label: benchmarkName,
      hint: t("benchmarkHint"),
      value: rate(current.benchmark),
      tone: toneClass(current.benchmark),
    });
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle>{t("performance")}</CardTitle>
        <div role="group" aria-label={t("periodGroup")} className="flex gap-1">
          {periods.map((p) => (
            <Button
              key={p.period}
              variant={selected === p.period ? "secondary" : "ghost"}
              size="sm"
              aria-pressed={selected === p.period}
              className="h-7 px-2 text-xs"
              onClick={() => setSelected(p.period)}
            >
              {t(PERIOD_LABEL_KEY[p.period])}
            </Button>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        <dl>
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex items-start justify-between gap-4 py-3 border-b border-border last:border-0"
            >
              <dt className="min-w-0">
                <span className="text-sm font-medium">{row.label}</span>
                <span className="block text-xs text-muted-foreground">{row.hint}</span>
              </dt>
              <dd
                className={cn(
                  "shrink-0 text-sm font-mono font-semibold tabular-nums text-right",
                  row.tone,
                  row.sensitive && "sensitive-amount"
                )}
              >
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
        {current.annualized && (
          <p className="pt-2 text-xs text-muted-foreground">{t("annualizedNote")}</p>
        )}
      </CardContent>
    </Card>
  );
}
