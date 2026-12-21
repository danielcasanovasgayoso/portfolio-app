// Investments domain: holdings aggregation and value history.
// This service never touches the wallet or real-estate domains.

import { db } from "@/lib/db";
import { scopedDb } from "@/lib/scoped-db";
import type { PortfolioSummary, Holding, CategoryTotal } from "@/types/portfolio";
import type { Prisma } from "@prisma/client";
import type { SeriesPoint } from "@/lib/series";
import { computePortfolioHistory, type PortfolioHistoryPoint } from "./portfolio-history.calc";
import {
  PERFORMANCE_PERIODS,
  benchmarkShadowValues,
  computeAssetPerformance,
  computeMonthlyPerformance,
  computePeriodPerformance,
  type AssetPerformance,
  type MonthlyPerformance,
  type PeriodPerformance,
} from "./performance.calc";
import { getBenchmarkSeries } from "./benchmark.service";

/** Prisma return type for a holding with asset + latest price */
type DbHoldingWithAsset = Prisma.HoldingGetPayload<{
  include: { asset: { include: { prices: true } } };
}>;

/** Shared include clause for holding queries */
const holdingInclude = {
  asset: {
    include: {
      prices: {
        orderBy: { date: "desc" as const },
        take: 1,
      },
    },
  },
} as const;

/**
 * Maps a Prisma holding row to the Holding DTO
 */
function mapDbHoldingToDto(h: DbHoldingWithAsset): Holding {
  const latestPrice = h.asset.prices[0];
  const currentPrice = latestPrice?.close ? Number(latestPrice.close) : null;
  const shares = Number(h.shares);
  const costBasis = Number(h.costBasis);
  const avgPrice = Number(h.avgPrice);
  const isManual = h.asset.manualPricing;
  // Without a market price, the value the last operations gave the units.
  const bookValue = h.marketValue === null ? costBasis : Number(h.marketValue);
  const marketValue = !isManual && currentPrice ? shares * currentPrice : bookValue;
  const gainLoss = marketValue - costBasis;
  const gainLossPercent = costBasis > 0 ? gainLoss / costBasis : 0;

  return {
    id: h.id,
    assetId: h.assetId,
    name: h.asset.name,
    isin: h.asset.isin,
    ticker: h.asset.ticker ?? null,
    category: h.asset.category,
    shares,
    costBasis,
    avgPrice,
    currentPrice: isManual ? marketValue : currentPrice,
    priceDate: latestPrice?.date?.toISOString().split("T")[0] || null,
    marketValue,
    gainLoss,
    gainLossPercent,
    manualPricing: isManual,
  };
}

/**
 * Fetches all holdings for a user, grouped by asset class
 */
export async function getPortfolioData(userId: string): Promise<PortfolioSummary> {
  const dbHoldings = await scopedDb(userId).holding.findMany({
    where: {
      shares: { gt: 0 },
    },
    include: holdingInclude,
  });

  const holdings: Holding[] = dbHoldings.map(mapDbHoldingToDto);

  // Sort by market value descending
  const sortByValue = (a: Holding, b: Holding) => b.marketValue - a.marketValue;

  // Group by asset class and sort each group
  const funds = holdings.filter((h) => h.category === "FUND").sort(sortByValue);
  const etfs = holdings.filter((h) => h.category === "ETF").sort(sortByValue);
  const stocks = holdings.filter((h) => h.category === "STOCK").sort(sortByValue);
  const pensions = holdings.filter((h) => h.category === "PENSION").sort(sortByValue);

  return {
    holdings: { funds, etfs, stocks, pensions },
    totals: {
      funds: calculateCategoryTotal(funds),
      etfs: calculateCategoryTotal(etfs),
      stocks: calculateCategoryTotal(stocks),
      pensions: calculateCategoryTotal(pensions),
      total: calculateCategoryTotal(holdings),
    },
  };
}

function calculateCategoryTotal(holdings: Holding[]): CategoryTotal | null {
  if (holdings.length === 0) return null;

  const costBasis = holdings.reduce((sum, h) => sum + h.costBasis, 0);
  const marketValue = holdings.reduce((sum, h) => sum + h.marketValue, 0);
  const gainLoss = marketValue - costBasis;
  const gainLossPercent = costBasis > 0 ? gainLoss / costBasis : 0;

  return { costBasis, marketValue, gainLoss, gainLossPercent };
}

/**
 * Read-only summary of the investments domain, for cross-domain aggregation
 * (dashboard). Exposes totals only — no entities leak out.
 */
export async function getInvestmentsSummary(userId: string): Promise<{
  marketValue: number;
  costBasis: number;
  gainLoss: number;
  gainLossPercent: number;
  holdingsCount: number;
}> {
  const data = await getPortfolioData(userId);
  const total = data.totals.total;
  const holdingsCount =
    data.holdings.funds.length +
    data.holdings.etfs.length +
    data.holdings.stocks.length +
    data.holdings.pensions.length;

  return {
    marketValue: total?.marketValue ?? 0,
    costBasis: total?.costBasis ?? 0,
    gainLoss: total?.gainLoss ?? 0,
    gainLossPercent: total?.gainLossPercent ?? 0,
    holdingsCount,
  };
}

/**
 * Gets a single holding by holding ID for a user
 */
export async function getHoldingById(userId: string, holdingId: string): Promise<Holding | null> {
  const dbHolding = await scopedDb(userId).holding.findFirst({
    where: { id: holdingId },
    include: holdingInclude,
  });

  if (!dbHolding) return null;

  return mapDbHoldingToDto(dbHolding);
}

/**
 * Gets transactions for a specific asset belonging to a user
 */
export async function getAssetTransactions(userId: string, assetId: string) {
  const transactions = await scopedDb(userId).transaction.findMany({
    where: { assetId },
    orderBy: { date: "desc" },
    take: 50,
  });

  return transactions.map((t) => ({
    id: t.id,
    type: t.type,
    date: t.date.toISOString().split("T")[0],
    shares: Number(t.shares),
    pricePerShare: t.pricePerShare ? Number(t.pricePerShare) : null,
    totalAmount: Number(t.totalAmount),
    fees: t.fees ? Number(t.fees) : 0,
  }));
}

/**
 * Loads a user's transactions and prices and rebuilds the portfolio day by
 * day (value, external flows, net invested). See computePortfolioHistory.
 */
export async function getPortfolioHistory(
  userId: string
): Promise<PortfolioHistoryPoint[]> {
  // Transactions and assets are user-scoped automatically; Price is a global
  // table so it stays on the raw client and is scoped via its `asset` relation.
  const sdb = scopedDb(userId);
  const [transactions, assets, prices] = await Promise.all([
    sdb.transaction.findMany({
      // Same order as the FIFO holding calculation.
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
      select: {
        assetId: true,
        type: true,
        date: true,
        shares: true,
        pricePerShare: true,
        totalAmount: true,
      },
    }),
    sdb.asset.findMany({
      select: { id: true, manualPricing: true },
    }),
    db.price.findMany({
      where: {
        asset: { userId },
      },
      orderBy: { date: "asc" },
      select: { assetId: true, date: true, close: true },
    }),
  ]);

  return computePortfolioHistory(
    transactions.map((t) => ({
      assetId: t.assetId,
      type: t.type,
      date: toDateString(t.date),
      shares: Number(t.shares),
      pricePerShare: t.pricePerShare === null ? null : Number(t.pricePerShare),
      totalAmount: Number(t.totalAmount),
    })),
    prices.map((p) => ({
      assetId: p.assetId,
      date: toDateString(p.date),
      close: Number(p.close),
    })),
    new Set(assets.filter((a) => a.manualPricing).map((a) => a.id))
  );
}

/**
 * Historical market value of the investments portfolio, as { date, close }
 * points (the shape the evolution charts and the dashboard expect).
 */
export async function getPortfolioValueHistory(
  userId: string
): Promise<SeriesPoint[]> {
  const history = await getPortfolioHistory(userId);
  return history.map((p) => ({ date: p.date, close: p.close }));
}

export interface PortfolioPerformanceData {
  /** Value, net invested and (when available) the benchmark shadow value. */
  series: { date: string; close: number; invested: number; benchmark?: number }[];
  /** Metrics per period, in PERFORMANCE_PERIODS order; periods with no data are left out. */
  periods: PeriodPerformance[];
  /** Market result of the last 12 months, oldest first. */
  months: MonthlyPerformance[];
  /** Display name of the benchmark, or null when it could not be loaded. */
  benchmarkName: string | null;
  /** The benchmark reaches back to the first contribution, so `series` has it. */
  hasBenchmarkSeries: boolean;
}

/**
 * Value history plus return metrics (TWR, XIRR, profit) for YTD, the last
 * year and since the start, compared with the benchmark when it loads.
 */
export async function getPortfolioPerformance(
  userId: string
): Promise<PortfolioPerformanceData> {
  const history = await getPortfolioHistory(userId);
  if (history.length === 0) {
    return {
      series: [],
      periods: [],
      months: [],
      benchmarkName: null,
      hasBenchmarkSeries: false,
    };
  }

  const benchmark = await getBenchmarkSeries(userId, history[0].date);
  const today = toDateString(new Date());
  const shadow = benchmark ? benchmarkShadowValues(history, benchmark.series) : [];

  const periods = PERFORMANCE_PERIODS.map((period) =>
    computePeriodPerformance(history, period, today, benchmark?.series ?? null)
  ).filter((p): p is PeriodPerformance => p !== null);

  return {
    series: history.map((p, i) => ({
      date: p.date,
      close: p.close,
      invested: p.invested,
      ...(shadow.length > 0 ? { benchmark: shadow[i] } : {}),
    })),
    periods,
    months: computeMonthlyPerformance(history),
    benchmarkName: benchmark?.name ?? null,
    hasBenchmarkSeries: shadow.length > 0,
  };
}

/**
 * Cash-flow metrics for one asset: profit including sales, dividends and
 * fees, and its money-weighted return since the first transaction.
 */
export async function getAssetPerformance(
  userId: string,
  assetId: string,
  marketValue: number,
  valuationDate: string
): Promise<AssetPerformance | null> {
  const transactions = await scopedDb(userId).transaction.findMany({
    where: { assetId },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    select: { type: true, date: true, totalAmount: true },
  });

  return computeAssetPerformance(
    transactions.map((t) => ({
      type: t.type,
      date: toDateString(t.date),
      totalAmount: Number(t.totalAmount),
    })),
    marketValue,
    valuationDate
  );
}

function toDateString(date: Date): string {
  return date.toISOString().split("T")[0];
}
