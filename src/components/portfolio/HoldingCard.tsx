"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { gainTextClass } from "@/lib/formatters";
import { useFormatters } from "@/lib/use-formatters";
import type { Holding } from "@/types/portfolio";
import { cn } from "@/lib/utils";
import { getAssetAccentColor } from "@/lib/asset-colors";
import { ChevronRight } from "lucide-react";

interface HoldingCardProps {
  holding: Holding;
  totalPortfolioValue: number;
  accentColor?: string;
  /** Date most prices are from; the row only shows its own when it differs. */
  latestPriceDate: string | null;
}

/** One holding as a list row: what it is on the left, what it is worth on the right. */
export function HoldingCard({
  holding,
  totalPortfolioValue,
  accentColor,
  latestPriceDate,
}: HoldingCardProps) {
  const { formatCurrency, formatPercent, formatWeight, formatDate } = useFormatters();
  const t = useTranslations("portfolio");

  const weight =
    totalPortfolioValue > 0 ? holding.marketValue / totalPortfolioValue : 0;

  // Manual assets (cash / other) have no real cost basis, so gain/loss is
  // structurally zero and price/date are meaningless — show value + weight only.
  const isManual = holding.manualPricing === true;
  const showPerformance = !isManual && holding.currentPrice !== null;
  const isStale = showPerformance && holding.priceDate !== latestPriceDate;

  return (
    <Link
      href={`/investments/assets/${holding.id}`}
      className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted sm:px-5"
    >
      <span
        aria-hidden
        className="w-1 shrink-0 self-stretch rounded-full"
        style={{ backgroundColor: accentColor ?? getAssetAccentColor(holding.id) }}
      />
      <span className="min-w-0 flex-1">
        {/* Two lines rather than an ellipsis: fund names differ at the end. */}
        <span className="line-clamp-2 text-sm leading-snug font-semibold text-foreground">
          {holding.name}
        </span>
        <span className="mt-0.5 block text-xs text-muted-foreground tabular-nums">
          {formatWeight(weight)}
          {showPerformance && (
            <>
              {" · "}
              <span className="sensitive-amount">{formatCurrency(holding.currentPrice)}</span>
            </>
          )}
          {isStale && holding.priceDate && ` · ${formatDate(holding.priceDate)}`}
          {!isManual && !showPerformance && ` · ${t("noPrice")}`}
        </span>
      </span>
      <span className="shrink-0 text-right tabular-nums">
        <span className="block text-sm leading-snug font-semibold text-foreground sensitive-amount">
          {formatCurrency(holding.marketValue)}
        </span>
        {showPerformance && (
          <span className={cn("mt-0.5 block text-xs font-medium", gainTextClass(holding.gainLoss))}>
            <span className="sensitive-amount">
              {holding.gainLoss > 0 ? "+" : ""}
              {formatCurrency(holding.gainLoss)}
            </span>
            <span className="block sm:ml-2 sm:inline">{formatPercent(holding.gainLossPercent)}</span>
          </span>
        )}
      </span>
      <ChevronRight className="hidden h-4 w-4 shrink-0 text-muted-foreground sm:block" aria-hidden />
    </Link>
  );
}
