// Benchmark price history for the investments performance comparison.
// Read-only reference data from EODHD, cached in Next's data cache.

import { fetchHistoricalPrices } from "@/lib/eodhd";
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

function benchmarkConfig(): { symbol: string; name: string } {
  const override = process.env.BENCHMARK_SYMBOL?.trim();
  return override ? { symbol: override, name: override } : DEFAULT_BENCHMARK;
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
  const { symbol, name } = benchmarkConfig();
  try {
    const settings = await getSettings(userId);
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

    return series.length > 0 ? { name, series } : null;
  } catch (error) {
    console.warn(
      `Benchmark ${symbol} unavailable:`,
      error instanceof Error ? error.message : error
    );
    return null;
  }
}
