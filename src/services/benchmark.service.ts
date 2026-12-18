// Benchmark price history for the investments performance comparison.
// Read-only reference data from EODHD, cached in Next's data cache.
//
// The benchmark is, in order of preference: the asset the user picked in
// Settings (one of their own funds, ETFs or stocks), the BENCHMARK_SYMBOL
// environment variable, or the default index below.

import { fetchHistoricalPrices } from "@/lib/eodhd";
import { scopedDb } from "@/lib/scoped-db";
import type { SeriesPoint } from "@/lib/series";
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

/**
 * Daily closes of the benchmark from `from` (YYYY-MM-DD) to today. Null when
 * no EODHD key is configured or the request fails: the comparison is optional
 * and must never break the page.
 */
export async function getBenchmarkSeries(
  userId: string,
  from: string
): Promise<BenchmarkSeries | null> {
  let symbol = defaultBenchmark().symbol;
  try {
    const settings = await getSettings(userId);
    const chosen = settings.benchmarkIsin
      ? (await getBenchmarkOptions(userId)).find((o) => o.isin === settings.benchmarkIsin) ?? null
      : null;
    const resolved = resolveBenchmark(chosen);
    symbol = resolved.symbol;

    const prices = await fetchHistoricalPrices(symbol, {
      from: new Date(`${from}T00:00:00Z`),
      period: "d",
      apiKey: settings.eodhdApiKey,
      revalidateSeconds: CACHE_SECONDS,
    });

    const series = prices
      .map((p) => ({
        date: p.date,
        close: p.adjusted_close > 0 ? p.adjusted_close : p.close,
      }))
      .filter((p) => p.close > 0)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

    return series.length > 0 ? { name: resolved.name, series } : null;
  } catch (error) {
    console.warn(
      `Benchmark ${symbol} unavailable:`,
      error instanceof Error ? error.message : error
    );
    return null;
  }
}
