// Benchmark price history for the investments performance comparison.
// Read-only reference data from EODHD, cached in Next's data cache, extended
// back with the prices stored for the user's own assets: EODHD plans can limit
// how far back they serve (one year on the free plan).
//
// The benchmark is, in order of preference: the asset the user picked in
// Settings (one of their own funds, ETFs or stocks), the BENCHMARK_SYMBOL
// environment variable, or the default index below.

import { fetchHistoricalPrices } from "@/lib/eodhd";
import { db } from "@/lib/db";
import { scopedDb } from "@/lib/scoped-db";
import { extendSeriesBack, type SeriesPoint } from "@/lib/series";
import { SERIES_START_GAP_DAYS } from "./performance.calc";
import { getSettings } from "./settings.service";

/**
 * iShares Core MSCI World UCITS ETF (Acc), Euronext Amsterdam, in EUR.
 * Accumulating, so its price is already a total-return series. Override with
 * the BENCHMARK_SYMBOL environment variable (any EODHD symbol, e.g.
 * "VWCE.XETRA"); the symbol is then used as the display name.
 */
const DEFAULT_BENCHMARK = { symbol: "IWDA.AS", name: "MSCI World (IWDA)" };
const CACHE_SECONDS = 12 * 60 * 60;

export interface BenchmarkSeries {
  name: string;
  series: SeriesPoint[];
}

/** One of the user's assets that can serve as the benchmark. */
export interface BenchmarkOption {
  isin: string;
  ticker: string;
  name: string;
}

/** The market index used when the user has not picked an asset. */
export function defaultBenchmark(
  envSymbol = process.env.BENCHMARK_SYMBOL
): { symbol: string; name: string } {
  const override = envSymbol?.trim();
  return override ? { symbol: override, name: override } : DEFAULT_BENCHMARK;
}

/** EODHD symbol and display name for the chosen asset, or the default. */
export function resolveBenchmark(
  chosen: BenchmarkOption | null,
  envSymbol = process.env.BENCHMARK_SYMBOL
): { symbol: string; name: string } {
  return chosen ? { symbol: chosen.ticker, name: chosen.name } : defaultBenchmark(envSymbol);
}

/**
 * The user's assets that have a market price feed, for the benchmark picker.
 * Manual-priced assets have no price history to compare against.
 */
export async function getBenchmarkOptions(userId: string): Promise<BenchmarkOption[]> {
  const assets = await scopedDb(userId).asset.findMany({
    where: { manualPricing: false, ticker: { not: null } },
    select: { isin: true, ticker: true, name: true },
    orderBy: { name: "asc" },
  });
  return assets.flatMap((a) => (a.ticker ? [{ isin: a.isin, ticker: a.ticker, name: a.name }] : []));
}

/** Closes stored for the user's asset with this symbol, oldest first. */
async function getStoredSeries(
  userId: string,
  symbol: string,
  from: Date
): Promise<SeriesPoint[]> {
  // Price is a global table, scoped here through its asset's owner.
  const prices = await db.price.findMany({
    where: { asset: { userId, ticker: symbol }, date: { gte: from } },
    orderBy: { date: "asc" },
    select: { date: true, close: true },
  });
  return prices.map((p) => ({
    date: p.date.toISOString().split("T")[0],
    close: Number(p.close),
  }));
}

/** Daily closes served by EODHD, oldest first. Empty when it is unavailable. */
async function getMarketSeries(
  symbol: string,
  from: Date,
  apiKey: string | null
): Promise<SeriesPoint[]> {
  try {
    const prices = await fetchHistoricalPrices(symbol, {
      from,
      period: "d",
      apiKey,
      revalidateSeconds: CACHE_SECONDS,
    });
    return prices
      .map((p) => ({
        date: p.date,
        close: p.adjusted_close > 0 ? p.adjusted_close : p.close,
      }))
      .filter((p) => p.close > 0)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  } catch (error) {
    console.warn(
      `Benchmark ${symbol} unavailable:`,
      error instanceof Error ? error.message : error
    );
    return [];
  }
}

/**
 * Daily closes of the benchmark from `from` (YYYY-MM-DD) to today, plus a few
 * days before so a start on a weekend has a price. The series can start later
 * than asked when no source goes back that far. Null when there is no data at
 * all: the comparison is optional and must never break the page.
 */
export async function getBenchmarkSeries(
  userId: string,
  from: string
): Promise<BenchmarkSeries | null> {
  try {
    const settings = await getSettings(userId);
    const chosen = settings.benchmarkIsin
      ? (await getBenchmarkOptions(userId)).find((o) => o.isin === settings.benchmarkIsin) ?? null
      : null;
    const { symbol, name } = resolveBenchmark(chosen);

    const start = new Date(`${from}T00:00:00Z`);
    start.setUTCDate(start.getUTCDate() - SERIES_START_GAP_DAYS);

    const [market, stored] = await Promise.all([
      getMarketSeries(symbol, start, settings.eodhdApiKey),
      getStoredSeries(userId, symbol, start),
    ]);
    const series = extendSeriesBack(market, stored);

    return series.length > 0 ? { name, series } : null;
  } catch (error) {
    console.warn("Benchmark unavailable:", error instanceof Error ? error.message : error);
    return null;
  }
}
