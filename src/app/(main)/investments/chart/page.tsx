import { getTranslations } from "next-intl/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SubPageHeader, SubPageMain } from "@/components/layout/PageHeader";
import {
  getPortfolioData,
  getPortfolioPerformance,
} from "@/services/portfolio.service";
import { gainTextClass } from "@/lib/formatters";
import { getFormatters } from "@/lib/formatters.server";
import { cn } from "@/lib/utils";
import { PriceChart, type ChartLine } from "@/components/charts";
import { PerformanceCard } from "@/components/portfolio/PerformanceCard";
import { requireAuth } from "@/lib/auth";

const INVESTED_COLOR = "hsl(220, 9%, 55%)";
const BENCHMARK_COLOR = "hsl(217, 91%, 60%)";

export default async function InvestmentsChartPage() {
  const { formatCurrency, formatPercent, intlLocale } = await getFormatters();
  const user = await requireAuth();
  const t = await getTranslations("portfolioChart");

  // Investments domain only — wallet cash and real-estate equity are
  // aggregated exclusively on the dashboard.
  const [data, performance] = await Promise.all([
    getPortfolioData(user.id),
    getPortfolioPerformance(user.id),
  ]);

  const totalValue = data.totals.total?.marketValue ?? 0;
  const monthFormatter = new Intl.DateTimeFormat(intlLocale, {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const months = [...performance.months].reverse(); // Most recent first

  const extraLines: ChartLine[] = [
    {
      dataKey: "invested",
      name: t("netContributions"),
      color: INVESTED_COLOR,
      dashed: true,
    },
  ];
  if (performance.benchmarkName && performance.hasBenchmarkSeries) {
    extraLines.push({
      dataKey: "benchmark",
      name: t("benchmarkShadow", { name: performance.benchmarkName }),
      color: BENCHMARK_COLOR,
      dashed: true,
    });
  }

  return (
    <div className="min-h-screen pb-nav">
      <SubPageHeader
        title={t("title")}
        backHref="/investments"
        backLabel={t("backToInvestments")}
        actions={
          <p className="text-sm font-semibold tabular-nums sensitive-amount">
            {formatCurrency(totalValue)}
          </p>
        }
      />

      <SubPageMain>
        {performance.series.length > 1 ? (
          <Card>
            <CardContent>
              <PriceChart
                data={performance.series}
                showTimeframes
                seriesLabel={t("value")}
                extraLines={extraLines}
                contributionsKey="invested"
              />
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent>
              <p className="py-6 text-center text-sm text-muted-foreground">
                {t("noData")}
              </p>
            </CardContent>
          </Card>
        )}

        {performance.periods.length > 0 && (
          <PerformanceCard
            periods={performance.periods}
            benchmarkName={performance.benchmarkName}
          />
        )}

        {months.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>{t("monthlyChanges")}</CardTitle>
              <p className="text-xs text-muted-foreground">{t("monthlyChangesHint")}</p>
            </CardHeader>
            <CardContent>
              {months.map((m) => {
                const isPositive = m.profit >= 0;
                return (
                  <div
                    key={m.month}
                    className="flex items-start justify-between gap-3 border-b border-border py-3 last:border-0"
                  >
                    <div className="min-w-0">
                      <span className="text-sm font-medium capitalize">
                        {monthFormatter.format(new Date(`${m.month}-15T00:00:00Z`))}
                      </span>
                      {m.netFlows !== 0 && (
                        <span className="block text-xs text-muted-foreground sensitive-amount">
                          {m.netFlows > 0
                            ? t("contributed", { amount: formatCurrency(m.netFlows) })
                            : t("withdrawn", { amount: formatCurrency(-m.netFlows) })}
                        </span>
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-semibold tabular-nums sensitive-amount">
                        {formatCurrency(m.endValue)}
                      </p>
                      <p
                        className={cn(
                          "text-xs tabular-nums",
                          gainTextClass(m.profit)
                        )}
                      >
                        <span className="sensitive-amount">
                          {isPositive ? "+" : ""}
                          {formatCurrency(m.profit)}
                        </span>{" "}
                        ({formatPercent(m.twr)})
                      </p>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        )}
      </SubPageMain>
    </div>
  );
}
