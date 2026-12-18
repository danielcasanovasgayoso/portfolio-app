import { notFound } from "next/navigation";
import { CopyTickerButton } from "@/components/asset-detail/CopyTickerButton";
import { AssetCategorySelect } from "@/components/asset-detail/AssetCategorySelect";
import { SubPageHeader } from "@/components/layout/PageHeader";
import { getTranslations } from "next-intl/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  getHoldingById,
  getAssetTransactions,
  getAssetPerformance,
} from "@/services/portfolio.service";
import { getPriceHistory } from "@/services/price.service";
import { getGainClass } from "@/lib/formatters";
import { getFormatters } from "@/lib/formatters.server";
import { cn } from "@/lib/utils";
import { PriceChart } from "@/components/charts";
import { TransactionTimeline } from "@/components/asset-detail/TransactionTimeline";
import { RefreshAssetButton } from "@/components/asset-detail/RefreshAssetButton";
import { requireAuth } from "@/lib/auth";

interface AssetDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function AssetDetailPage({
  params,
}: AssetDetailPageProps) {
  const { formatCurrency, formatPercent, formatShares, formatDate } = await getFormatters();
  const user = await requireAuth();
  const { id } = await params;
  const holding = await getHoldingById(user.id, id);
  const t = await getTranslations("assetDetail");

  if (!holding) {
    notFound();
  }

  // Fetch price history, transactions and cash-flow metrics in parallel.
  // Manual-pricing assets are valued at cost, so a return on them is noise.
  const valuationDate = holding.priceDate ?? new Date().toISOString().split("T")[0];
  const [priceHistory, transactions, assetPerformance] = await Promise.all([
    holding.assetId ? getPriceHistory(holding.assetId) : Promise.resolve([]),
    holding.assetId ? getAssetTransactions(user.id, holding.assetId) : Promise.resolve([]),
    holding.assetId && !holding.manualPricing
      ? getAssetPerformance(user.id, holding.assetId, holding.marketValue, valuationDate)
      : Promise.resolve(null),
  ]);

  const gainClass = getGainClass(holding.gainLoss);
  const isPositive = gainClass === "positive";

  // Format price data for chart
  const chartData = priceHistory.map((p) => ({
    date: p.date.toISOString().split("T")[0],
    close: p.close,
    open: p.open,
    high: p.high,
    low: p.low,
  }));

  return (
    <div className="min-h-screen pb-nav">
      <SubPageHeader
        title={holding.name}
        backHref="/investments"
        backLabel={t("backToInvestments")}
        actions={
          <>
            {holding.assetId && (
              <AssetCategorySelect
                assetId={holding.assetId}
                category={holding.category}
              />
            )}
            {!holding.manualPricing && holding.assetId && (
              <RefreshAssetButton assetId={holding.assetId} />
            )}
          </>
        }
      />

      <main className="p-4 space-y-4">
        {!holding.manualPricing && chartData.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>{t("priceHistory")}</CardTitle>
            </CardHeader>
            <CardContent>
              <PriceChart data={chartData} avgPrice={holding.avgPrice} />
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>{t("performance")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-between items-center py-2 border-b border-border">
              <span className="text-muted-foreground">
                {holding.manualPricing ? t("costBasis") : t("marketValue")}
              </span>
              <span className="font-semibold sensitive-amount">
                {formatCurrency(holding.marketValue)}
              </span>
            </div>
            {!holding.manualPricing && (
              <>
                <div className="flex justify-between items-center py-2 border-b border-border">
                  <span className="text-muted-foreground">{t("costBasis")}</span>
                  <span className="font-semibold sensitive-amount">
                    {formatCurrency(holding.costBasis)}
                  </span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-border">
                  <span className="text-muted-foreground">{t("unrealizedGainLoss")}</span>
                  <span
                    className={cn(
                      "font-semibold sensitive-amount",
                      isPositive
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-red-600 dark:text-red-400"
                    )}
                  >
                    {isPositive ? "+" : ""}
                    {formatCurrency(holding.gainLoss)}
                  </span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-border">
                  <span className="text-muted-foreground">{t("totalReturn")}</span>
                  <span
                    className={cn(
                      "font-semibold",
                      isPositive
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-red-600 dark:text-red-400"
                    )}
                  >
                    {formatPercent(holding.gainLossPercent)}
                  </span>
                </div>
                <div
                  className={cn(
                    "flex justify-between items-center py-2",
                    assetPerformance && "border-b border-border"
                  )}
                >
                  <span className="text-muted-foreground">{t("shares")}</span>
                  <span className="font-semibold sensitive-amount">
                    {formatShares(holding.shares)}
                  </span>
                </div>
                {assetPerformance && (
                  <>
                    <div className="flex justify-between items-center py-2 border-b border-border">
                      <span className="text-muted-foreground">{t("netInvested")}</span>
                      <span className="font-semibold sensitive-amount">
                        {formatCurrency(assetPerformance.netInvested)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center gap-4 py-2 border-b border-border">
                      <span className="text-muted-foreground">
                        {t("totalProfit")}
                        <span className="block text-xs">{t("totalProfitHint")}</span>
                      </span>
                      <span
                        className={cn(
                          "font-semibold sensitive-amount",
                          assetPerformance.profit >= 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-red-600 dark:text-red-400"
                        )}
                      >
                        {assetPerformance.profit > 0 ? "+" : ""}
                        {formatCurrency(assetPerformance.profit)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-2">
                      <span className="text-muted-foreground">{t("annualReturn")}</span>
                      <span
                        className={cn(
                          "font-semibold",
                          (assetPerformance.mwr ?? 0) >= 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-red-600 dark:text-red-400"
                        )}
                      >
                        {formatPercent(assetPerformance.mwr)}
                        {assetPerformance.mwr !== null && assetPerformance.annualized
                          ? ` ${t("perYear")}`
                          : ""}
                      </span>
                    </div>
                  </>
                )}
              </>
            )}
          </CardContent>
        </Card>

        {!holding.manualPricing && (
          <Card>
            <CardHeader>
              <CardTitle>{t("priceInformation")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex justify-between items-center py-2 border-b border-border">
                <span className="text-muted-foreground">ISIN</span>
                <span className="font-semibold">{holding.isin}</span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-border">
                <span className="text-muted-foreground">{t("ticker")}</span>
                <span className="font-semibold flex items-center">
                  {holding.ticker && <CopyTickerButton ticker={holding.ticker} />}
                  {holding.ticker || "—"}
                </span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-border">
                <span className="text-muted-foreground">{t("currentPrice")}</span>
                <span className="font-semibold sensitive-amount">
                  {holding.currentPrice
                    ? formatCurrency(holding.currentPrice)
                    : "—"}
                </span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-border">
                <span className="text-muted-foreground">{t("averagePrice")}</span>
                <span className="font-semibold sensitive-amount">
                  {formatCurrency(holding.avgPrice)}
                </span>
              </div>
              {holding.priceDate && (
                <div className="flex justify-between items-center py-2">
                  <span className="text-muted-foreground">{t("priceDate")}</span>
                  <span className="font-semibold">
                    {formatDate(holding.priceDate)}
                  </span>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>{t("transactionHistory")}</CardTitle>
          </CardHeader>
          <CardContent>
            {transactions.length > 0 ? (
              <TransactionTimeline transactions={transactions} currentPrice={holding.manualPricing ? null : holding.currentPrice} />
            ) : (
              <p className="text-sm text-muted-foreground">{t("noTransactions")}</p>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
