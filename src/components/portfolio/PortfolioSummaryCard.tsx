import Link from "next/link";
import { useTranslations } from "next-intl";
import { gainTextClass } from "@/lib/formatters";
import { useFormatters } from "@/lib/use-formatters";
import type { CategoryTotal } from "@/types/portfolio";
import { cn } from "@/lib/utils";
import { ChevronRight } from "lucide-react";

interface PortfolioSummaryCardProps {
  /** Aggregated totals of every investment holding. */
  totals: CategoryTotal | null;
  /** Date of the most recent price behind the total. */
  latestPriceDate: string | null;
}

/**
 * Hero card of the investments screen: total market value with invested
 * capital and unrealized gain. Links to the investments evolution chart.
 * Investments only — wallet cash and real estate live in their own domains.
 */
export function PortfolioSummaryCard({ totals, latestPriceDate }: PortfolioSummaryCardProps) {
  const { formatCurrency, formatPercent, formatDate } = useFormatters();
  const t = useTranslations("portfolio");

  if (!totals) {
    return (
      <article className="dark bg-hero-gradient rounded-xl shadow-ambient p-5 sm:p-8">
        <span className="label-sm mb-3 block">{t("marketValueFull")}</span>
        <p className="text-4xl font-bold tracking-tight text-muted-foreground">—</p>
      </article>
    );
  }

  return (
    <Link href="/investments/chart" className="block">
      <article className="dark bg-hero-gradient rounded-xl shadow-ambient p-5 sm:p-8 transition-transform duration-150 active:scale-[0.99]">
        <div className="mb-3 flex items-center justify-between gap-3">
          <span className="label-sm">{t("marketValueFull")}</span>
          <span className="flex shrink-0 items-center gap-0.5 text-xs font-medium text-foreground">
            {t("evolution")}
            <ChevronRight className="h-4 w-4" aria-hidden />
          </span>
        </div>

        <p className="text-3xl min-[360px]:text-4xl sm:text-5xl md:text-6xl whitespace-nowrap font-bold tracking-tight text-foreground sensitive-amount">
          {formatCurrency(totals.marketValue)}
        </p>
        <p className="mt-1.5 mb-5 text-xs text-muted-foreground">
          {latestPriceDate && t("pricesAsOf", { date: formatDate(latestPriceDate) })}
        </p>

        <div className="grid grid-cols-2 divide-x divide-border">
          <div className="min-w-0 space-y-1.5 pr-3 sm:pr-4">
            <span className="label-sm block">{t("invested")}</span>
            <p className="text-sm font-semibold text-foreground tabular-nums sensitive-amount">
              {formatCurrency(totals.costBasis)}
            </p>
          </div>
          <div className="min-w-0 space-y-1.5 pl-3 sm:pl-4">
            <span className="label-sm block">{t("gainLoss")}</span>
            <p
              className={cn(
                "flex flex-wrap gap-x-2 text-sm font-semibold tabular-nums",
                gainTextClass(totals.gainLoss)
              )}
            >
              <span className="whitespace-nowrap sensitive-amount">
                {totals.gainLoss > 0 ? "+" : ""}
                {formatCurrency(totals.gainLoss)}
              </span>
              <span className="whitespace-nowrap">{formatPercent(totals.gainLossPercent)}</span>
            </p>
          </div>
        </div>
      </article>
    </Link>
  );
}
