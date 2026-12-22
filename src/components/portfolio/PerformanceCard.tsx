"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataRow } from "@/components/ui/data-row";
import { Segmented } from "@/components/ui/segmented";
import { gainTextClass } from "@/lib/formatters";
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

  // Two shown decimals of a percentage are four of the ratio.
  const rateClass = (value: number | null) => gainTextClass((value ?? 0) * 100);

  const rows: { label: string; hint: string; value: string; tone: string; sensitive?: boolean }[] = [
    {
      label: t("profit"),
      hint: t("profitHint"),
      value: `${current.profit > 0 ? "+" : ""}${formatCurrency(current.profit)}`,
      tone: gainTextClass(current.profit),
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
      tone: rateClass(current.twr),
    },
    {
      label: t("mwr"),
      hint: t("mwrHint"),
      value: rate(current.mwr),
      tone: rateClass(current.mwr),
    },
  ];
  if (benchmarkName && current.benchmark !== null) {
    rows.push({
      label: benchmarkName,
      hint: t("benchmarkHint"),
      value: rate(current.benchmark),
      tone: rateClass(current.benchmark),
    });
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <CardTitle>{t("performance")}</CardTitle>
        <Segmented
          label={t("periodGroup")}
          value={selected}
          onChange={setSelected}
          options={periods.map((p) => ({
            value: p.period,
            label: t(PERIOD_LABEL_KEY[p.period]),
          }))}
          className="[&>button]:px-2.5"
        />
      </CardHeader>
      <CardContent>
        <dl>
          {rows.map((row) => (
            <DataRow
              key={row.label}
              label={<span className="font-medium text-foreground">{row.label}</span>}
              hint={row.hint}
              sensitive={row.sensitive}
              valueClassName={row.tone}
            >
              {row.value}
            </DataRow>
          ))}
        </dl>
        {current.annualized && (
          <p className="pt-2 text-xs text-muted-foreground">{t("annualizedNote")}</p>
        )}
      </CardContent>
    </Card>
  );
}
