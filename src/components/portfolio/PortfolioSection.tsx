import { useTranslations } from "next-intl";
import { gainTextClass } from "@/lib/formatters";
import { useFormatters } from "@/lib/use-formatters";
import type { Holding, CategoryTotal } from "@/types/portfolio";
import { HoldingCard } from "./HoldingCard";
import { cn } from "@/lib/utils";

interface PortfolioSectionProps {
  title: string;
  holdings: Holding[];
  totals: CategoryTotal | null;
  totalPortfolioValue: number;
  accentColors?: Map<string, string>;
  latestPriceDate: string | null;
}

/** Holdings of one asset class in a single list, with the class totals above it. */
export function PortfolioSection({
  title,
  holdings,
  totals,
  totalPortfolioValue,
  accentColors,
  latestPriceDate,
}: PortfolioSectionProps) {
  const { formatCurrency, formatPercent, formatWeight } = useFormatters();
  const t = useTranslations("portfolio");

  if (holdings.length === 0) return null;

  // With a single holding its own row already shows value, weight and gain.
  const showTotals = totals !== null && holdings.length > 1;

  return (
    <section className="mb-8 px-4 md:px-8">
      <header className="flex items-end justify-between gap-4 px-1 pb-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold tracking-tight text-foreground">{title}</h2>
          <p className="text-xs text-muted-foreground tabular-nums">
            {t("assetCount", { count: holdings.length })}
            {showTotals &&
              totalPortfolioValue > 0 &&
              ` · ${formatWeight(totals.marketValue / totalPortfolioValue)}`}
          </p>
          {totals && (
            <p className="text-xs text-muted-foreground tabular-nums sensitive-amount">
              {t("investedAmount", { amount: formatCurrency(totals.costBasis) })}
            </p>
          )}
        </div>
        {showTotals && (
          <div className="shrink-0 text-right tabular-nums">
            <p className="text-lg leading-snug font-bold text-foreground sensitive-amount">
              {formatCurrency(totals.marketValue)}
            </p>
            <p className={cn("text-xs font-medium", gainTextClass(totals.gainLoss))}>
              <span className="sensitive-amount">
                {totals.gainLoss > 0 ? "+" : ""}
                {formatCurrency(totals.gainLoss)}
              </span>{" "}
              ({formatPercent(totals.gainLossPercent)})
            </p>
          </div>
        )}
      </header>

      <ul className="divide-y divide-border overflow-hidden rounded-xl bg-card shadow-ambient">
        {holdings.map((holding) => (
          <li key={holding.id}>
            <HoldingCard
              holding={holding}
              totalPortfolioValue={totalPortfolioValue}
              accentColor={accentColors?.get(holding.id)}
              latestPriceDate={latestPriceDate}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
