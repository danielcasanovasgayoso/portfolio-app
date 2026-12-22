import { notFound } from "next/navigation";
import { CopyTickerButton } from "@/components/asset-detail/CopyTickerButton";
import { AssetCategorySelect } from "@/components/asset-detail/AssetCategorySelect";
import { SubPageHeader, SubPageMain } from "@/components/layout/PageHeader";
import { getTranslations } from "next-intl/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataRow } from "@/components/ui/data-row";
import {
  getHoldingById,
  getAssetTransactions,
  getAssetPerformance,
} from "@/services/portfolio.service";
import { getPriceHistory } from "@/services/price.service";
import { gainTextClass } from "@/lib/formatters";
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

  // Format price data for chart
  const chartData = priceHistory.map((p) => ({
    date: p.date.toISOString().split("T")[0],
    close: p.close,
    open: p.open,
    high: p.high,
    low: p.low,
  }));

  const signed = (value: number) => `${value > 0 ? "+" : ""}${formatCurrency(value)}`;

  return (
    <div className="min-h-screen pb-nav">
      <SubPageHeader
        title={holding.name}
        backHref="/investments"
        backLabel={t("backToInvestments")}
        actions={
          !holding.manualPricing &&
          holding.assetId && <RefreshAssetButton assetId={holding.assetId} />
        }
      />

      <SubPageMain>
        {/* Two columns from md; on phones, in reading order */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:grid-rows-[auto_auto_1fr]">
          <Card className="md:col-span-2">
            <CardContent>
              <div className="flex items-start justify-between gap-3">
                <p className="label-sm pt-2">
                  {holding.manualPricing ? t("costBasis") : t("marketValue")}
                </p>
                {holding.assetId && (
                  <AssetCategorySelect assetId={holding.assetId} category={holding.category} />
                )}
              </div>
              <p className="mt-1 text-3xl font-bold whitespace-nowrap min-[360px]:text-4xl tracking-tight tabular-nums sensitive-amount">
                {formatCurrency(holding.marketValue)}
              </p>
              {!holding.manualPricing && (
                <p className="mt-2 flex flex-wrap items-baseline gap-x-2 text-sm">
                  <span
                    className={cn("font-semibold tabular-nums", gainTextClass(holding.gainLoss))}
                  >
                    <span className="sensitive-amount">{signed(holding.gainLoss)}</span>{" "}
                    ({formatPercent(holding.gainLossPercent)})
                  </span>
                  <span className="text-muted-foreground">{t("unrealizedGain")}</span>
                </p>
              )}
            </CardContent>
          </Card>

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

          {!holding.manualPricing && (
            <div className="space-y-4 md:col-start-2 md:row-span-2 md:row-start-2">
              <Card>
                <CardHeader>
                  <CardTitle>{t("performance")}</CardTitle>
                </CardHeader>
                <CardContent>
                  <dl className="-my-2.5">
                    <DataRow label={t("shares")} sensitive>
                      {formatShares(holding.shares)}
                    </DataRow>
                    <DataRow label={t("costBasis")} sensitive>
                      {formatCurrency(holding.costBasis)}
                    </DataRow>
                    {assetPerformance && (
                      <>
                        <DataRow label={t("netInvested")} sensitive>
                          {formatCurrency(assetPerformance.netInvested)}
                        </DataRow>
                        <DataRow
                          label={t("totalProfit")}
                          hint={t("totalProfitHint")}
                          valueClassName={gainTextClass(assetPerformance.profit)}
                          sensitive
                        >
                          {signed(assetPerformance.profit)}
                        </DataRow>
                        <DataRow
                          label={t("annualReturn")}
                          valueClassName={gainTextClass((assetPerformance.mwr ?? 0) * 100)}
                        >
                          {formatPercent(assetPerformance.mwr)}
                          {assetPerformance.mwr !== null && assetPerformance.annualized
                            ? ` ${t("perYear")}`
                            : ""}
                        </DataRow>
                      </>
                    )}
                  </dl>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>{t("priceInformation")}</CardTitle>
                </CardHeader>
                <CardContent>
                  <dl className="-my-2.5">
                    <DataRow label={t("currentPrice")} sensitive>
                      {holding.currentPrice ? formatCurrency(holding.currentPrice) : "—"}
                    </DataRow>
                    <DataRow label={t("averagePrice")} sensitive>
                      {formatCurrency(holding.avgPrice)}
                    </DataRow>
                    {holding.priceDate && (
                      <DataRow label={t("priceDate")}>{formatDate(holding.priceDate)}</DataRow>
                    )}
                    <DataRow label="ISIN">{holding.isin}</DataRow>
                    <DataRow label={t("ticker")}>
                      {holding.ticker ? (
                        <span className="inline-flex items-center gap-1">
                          <CopyTickerButton ticker={holding.ticker} />
                          {holding.ticker}
                        </span>
                      ) : (
                        "—"
                      )}
                    </DataRow>
                  </dl>
                </CardContent>
              </Card>
            </div>
          )}

          <Card
            className={cn(
              "self-start",
              holding.manualPricing ? "md:col-span-2" : "md:col-start-1"
            )}
          >
            <CardHeader>
              <CardTitle>{t("transactionHistory")}</CardTitle>
            </CardHeader>
            <CardContent>
              {transactions.length > 0 ? (
                <TransactionTimeline
                  transactions={transactions}
                  currentPrice={holding.manualPricing ? null : holding.currentPrice}
                />
              ) : (
                <p className="text-sm text-muted-foreground">{t("noTransactions")}</p>
              )}
            </CardContent>
          </Card>
        </div>
      </SubPageMain>
    </div>
  );
}
