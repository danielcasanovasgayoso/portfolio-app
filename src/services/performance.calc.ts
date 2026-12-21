// Pure return metrics: money-weighted (XIRR), time-weighted (TWR), period
// profit and a benchmark comparison. No database or framework dependencies.
//
// Conventions
// - Dates are YYYY-MM-DD strings (UTC calendar days).
// - Portfolio flows (`PortfolioHistoryPoint.flow`) are seen from the
//   portfolio: positive = money put in, negative = money taken out.
// - XIRR flows are seen from the investor: negative = paid in, positive =
//   received. The helpers below do the sign flip.
// - Rates for periods shorter than a year are cumulative over the period;
//   from one year on they are annualized (`annualized: true`). Annualizing a
//   few weeks of return turns noise into absurd percentages.

import type { TransactionType } from "@prisma/client";
import type { PortfolioHistoryPoint } from "./portfolio-history.calc";
import type { SeriesPoint } from "@/lib/series";

export interface DatedAmount {
  date: string; // YYYY-MM-DD
  amount: number;
}

export type PerformancePeriod = "YTD" | "1Y" | "ALL";
export const PERFORMANCE_PERIODS: PerformancePeriod[] = ["YTD", "1Y", "ALL"];

export interface PeriodPerformance {
  period: PerformancePeriod;
  startDate: string;
  endDate: string;
  /** Portfolio value just before the period (0 when it started inside it). */
  startValue: number;
  endValue: number;
  /** Money put in minus money taken out during the period. */
  netFlows: number;
  /** endValue − startValue − netFlows: what the market added or took away. */
  profit: number;
  /** Rates below are annualized (period of a year or more). */
  annualized: boolean;
  /** Time-weighted return: the investments' performance, ignoring timing. */
  twr: number | null;
  /** Money-weighted return (XIRR): the investor's return, timing included. */
  mwr: number | null;
  /** The benchmark's own return over the same dates. */
  benchmark: number | null;
}

const DAY_MS = 86_400_000;
const DAYS_PER_YEAR = 365;

export function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS
  );
}

/** Converts a cumulative return over `days` into an annual rate. */
export function annualize(cumulative: number, days: number): number {
  if (days <= 0) return cumulative;
  return Math.pow(1 + cumulative, DAYS_PER_YEAR / days) - 1;
}

/**
 * Solves Σ amount / (1 + r)^t = 0 for r, where `t` is in whatever unit the
 * caller wants the rate expressed in. Newton first, bisection as fallback.
 */
function solveRate(points: { t: number; amount: number }[]): number | null {
  const pts = points.filter((p) => p.amount !== 0);
  if (!pts.some((p) => p.amount < 0) || !pts.some((p) => p.amount > 0)) {
    return null;
  }
  if (!pts.some((p) => p.t > 0)) return null;

  const npv = (r: number) =>
    pts.reduce((s, p) => s + p.amount / Math.pow(1 + r, p.t), 0);
  const dnpv = (r: number) =>
    pts.reduce((s, p) => s - (p.t * p.amount) / Math.pow(1 + r, p.t + 1), 0);

  let r = 0.1;
  for (let i = 0; i < 100; i++) {
    const f = npv(r);
    const d = dnpv(r);
    if (!Number.isFinite(f) || !Number.isFinite(d) || d === 0) break;
    let next = r - f / d;
    if (next <= -1) next = (r - 1) / 2; // stay inside the domain
    if (Math.abs(next - r) < 1e-12) {
      if (Math.abs(npv(next)) < 1e-6 * scale(pts)) return next;
      break;
    }
    r = next;
  }

  // Bisection over a widening bracket.
  let lo = -0.999999;
  let hi = 1;
  let flo = npv(lo);
  let fhi = npv(hi);
  while (Math.sign(flo) === Math.sign(fhi) && hi < 1e9) {
    hi *= 10;
    fhi = npv(hi);
  }
  if (!Number.isFinite(flo) || Math.sign(flo) === Math.sign(fhi)) return null;

  for (let i = 0; i < 300; i++) {
    const mid = (lo + hi) / 2;
    const fm = npv(mid);
    if (Math.sign(fm) === Math.sign(flo)) {
      lo = mid;
      flo = fm;
    } else {
      hi = mid;
    }
    if (hi - lo < 1e-12) break;
  }
  return (lo + hi) / 2;
}

function scale(pts: { amount: number }[]): number {
  return Math.max(1, ...pts.map((p) => Math.abs(p.amount)));
}

/**
 * Annual internal rate of return for irregular cash flows (spreadsheet XIRR).
 * Amounts from the investor's point of view: negative = paid in, positive =
 * received (including the final value). Null when there is no solution.
 */
export function xirr(flows: DatedAmount[]): number | null {
  if (flows.length === 0) return null;
  const start = flows.reduce((m, f) => (f.date < m ? f.date : m), flows[0].date);
  return solveRate(
    flows.map((f) => ({
      t: daysBetween(start, f.date) / DAYS_PER_YEAR,
      amount: f.amount,
    }))
  );
}

/**
 * Money-weighted return over the span of `flows`: annualized when the span is
 * at least a year, otherwise the cumulative rate over the span.
 */
export function moneyWeightedReturn(
  flows: DatedAmount[]
): { rate: number | null; annualized: boolean } {
  if (flows.length === 0) return { rate: null, annualized: false };
  const dates = flows.map((f) => f.date).sort();
  const span = daysBetween(dates[0], dates[dates.length - 1]);
  if (span <= 0) return { rate: null, annualized: false };
  const annualized = span >= DAYS_PER_YEAR;
  const unit = annualized ? DAYS_PER_YEAR : span;
  const rate = solveRate(
    flows.map((f) => ({ t: daysBetween(dates[0], f.date) / unit, amount: f.amount }))
  );
  return { rate, annualized };
}

/**
 * Chain-linked time-weighted return over consecutive points, starting from
 * `startValue`. Each day's return treats inflows as arriving at the start of
 * the day and outflows as leaving at its end:
 *
 *   r = (V_t − V_{t−1} − F_t) / (V_{t−1} + max(F_t, 0))
 *
 * This keeps the denominator meaningful when a large buy lands on a tiny
 * position. Days with nothing invested are skipped. Null when no day counted.
 */
export function timeWeightedReturn(
  points: Pick<PortfolioHistoryPoint, "close" | "flow">[],
  startValue = 0
): number | null {
  let growth = 1;
  let counted = false;
  let prev = startValue;
  for (const p of points) {
    const base = prev + Math.max(p.flow, 0);
    if (base > 0) {
      growth *= 1 + (p.close - prev - p.flow) / base;
      counted = true;
    }
    prev = p.close;
  }
  return counted ? growth - 1 : null;
}

/** First day of the period, or null for "since the start". */
export function periodStartDate(
  period: PerformancePeriod,
  today: string
): string | null {
  const [y, m, d] = today.split("-").map(Number);
  switch (period) {
    case "YTD":
      return `${y}-01-01`;
    case "1Y":
      return new Date(Date.UTC(y - 1, m - 1, d)).toISOString().slice(0, 10);
    case "ALL":
      return null;
  }
}

/**
 * How long after a date a series may start and still price that date. Covers
 * weekends and holidays; a longer gap means the series lacks the history.
 */
export const SERIES_START_GAP_DAYS = 7;

/**
 * Close of the last point on or before `date`. A series that starts within
 * SERIES_START_GAP_DAYS after `date` yields its first close; one that starts
 * later has no value for that date (null), rather than a made-up one.
 */
export function valueOnOrBefore(series: SeriesPoint[], date: string): number | null {
  if (series.length === 0) return null;
  let lo = 0;
  let hi = series.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (series[mid].date <= date) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  if (found !== -1) return series[found].close;
  return daysBetween(date, series[0].date) <= SERIES_START_GAP_DAYS
    ? series[0].close
    : null;
}

/**
 * Return metrics for one period of the portfolio history.
 *
 * `today` sets the period boundaries; the period ends on the last point of
 * the history. Null when the history has no point inside the period.
 */
export function computePeriodPerformance(
  history: PortfolioHistoryPoint[],
  period: PerformancePeriod,
  today: string,
  benchmark: SeriesPoint[] | null = null
): PeriodPerformance | null {
  if (history.length === 0) return null;

  const boundary = periodStartDate(period, today);
  const before = boundary ? history.filter((p) => p.date < boundary) : [];
  const inPeriod = boundary ? history.filter((p) => p.date >= boundary) : history;
  if (inPeriod.length === 0) return null;

  const anchor = before.length > 0 ? before[before.length - 1] : null;
  const startValue = anchor?.close ?? 0;
  const startDate = anchor?.date ?? inPeriod[0].date;
  const last = inPeriod[inPeriod.length - 1];
  const endDate = last.date;
  const endValue = last.close;

  const netFlows = inPeriod.reduce((s, p) => s + p.flow, 0);
  const profit = endValue - startValue - netFlows;

  const span = daysBetween(startDate, endDate);
  const annualized = span >= DAYS_PER_YEAR;
  const toPeriodRate = (cumulative: number | null) =>
    cumulative === null ? null : annualized ? annualize(cumulative, span) : cumulative;

  const twr = toPeriodRate(timeWeightedReturn(inPeriod, startValue));

  const mwrFlows: DatedAmount[] = [];
  if (startValue > 0) mwrFlows.push({ date: startDate, amount: -startValue });
  for (const p of inPeriod) {
    if (p.flow !== 0) mwrFlows.push({ date: p.date, amount: -p.flow });
  }
  mwrFlows.push({ date: endDate, amount: endValue });
  const mwr = span > 0 ? moneyWeightedReturn(mwrFlows).rate : null;

  let benchmarkReturn: number | null = null;
  if (benchmark && benchmark.length > 0 && span > 0) {
    const b0 = valueOnOrBefore(benchmark, startDate);
    const b1 = valueOnOrBefore(benchmark, endDate);
    if (b0 && b1) benchmarkReturn = toPeriodRate(b1 / b0 - 1);
  }

  return {
    period,
    startDate,
    endDate,
    startValue,
    endValue,
    netFlows: Math.round(netFlows * 100) / 100,
    profit: Math.round(profit * 100) / 100,
    annualized,
    twr,
    mwr,
    benchmark: benchmarkReturn,
  };
}

/**
 * Value over time of a "shadow" portfolio that put every external flow of the
 * real one into the benchmark on the same day (public market equivalent).
 * Returns one value per history point, or nothing when the benchmark does not
 * reach back to the first flow: units bought at an unknown price would make
 * the whole line wrong.
 */
export function benchmarkShadowValues(
  history: Pick<PortfolioHistoryPoint, "date" | "flow">[],
  benchmark: SeriesPoint[]
): number[] {
  if (benchmark.length === 0) return [];
  const firstFlow = history.find((p) => p.flow !== 0);
  if (firstFlow && valueOnOrBefore(benchmark, firstFlow.date) === null) return [];

  let units = 0;
  return history.map((p) => {
    const price = valueOnOrBefore(benchmark, p.date);
    if (!price) return 0;
    if (p.flow !== 0) units += p.flow / price;
    return Math.round(units * price * 100) / 100;
  });
}

/** Transaction fields needed for one asset's cash-flow metrics. */
export interface AssetFlowTransaction {
  type: TransactionType;
  date: string; // YYYY-MM-DD
  totalAmount: number;
}

export interface AssetPerformance {
  /** Money put into this asset minus money taken out of it. */
  netInvested: number;
  /** Current value minus net invested: realized + unrealized + dividends − fees. */
  profit: number;
  /** Money-weighted return since the first transaction. */
  mwr: number | null;
  annualized: boolean;
}

/**
 * Cash-flow view of a single asset. Unlike the FIFO cost basis, this counts
 * gains already realized by sales, dividends received and fees paid. Transfers
 * count as money in or out of this asset at their transfer value.
 */
export function computeAssetPerformance(
  transactions: AssetFlowTransaction[],
  marketValue: number,
  valuationDate: string
): AssetPerformance | null {
  if (transactions.length === 0) return null;

  let netInvested = 0;
  const flows: DatedAmount[] = [];
  for (const t of transactions) {
    const intoAsset =
      t.type === "BUY" || t.type === "TRANSFER_IN" || t.type === "FEE"
        ? t.totalAmount
        : -t.totalAmount;
    netInvested += intoAsset;
    flows.push({ date: t.date, amount: -intoAsset });
  }
  flows.push({ date: valuationDate, amount: marketValue });

  const { rate, annualized } = moneyWeightedReturn(flows);
  return {
    netInvested: Math.round(netInvested * 100) / 100,
    profit: Math.round((marketValue - netInvested) * 100) / 100,
    mwr: rate,
    annualized,
  };
}

export interface MonthlyPerformance {
  month: string; // YYYY-MM
  endValue: number;
  /** Money put in minus money taken out during the month. */
  netFlows: number;
  /** Market result of the month: value change not caused by flows. */
  profit: number;
  /** Time-weighted return of the month. */
  twr: number | null;
}

/**
 * Month-by-month market result, oldest first, limited to the last
 * `maxMonths`. Unlike a plain value delta, a month with a large contribution
 * does not show up as a large gain.
 */
export function computeMonthlyPerformance(
  history: PortfolioHistoryPoint[],
  maxMonths = 12
): MonthlyPerformance[] {
  const byMonth = new Map<string, PortfolioHistoryPoint[]>();
  for (const p of history) {
    const month = p.date.slice(0, 7);
    if (!byMonth.has(month)) byMonth.set(month, []);
    byMonth.get(month)!.push(p);
  }

  const months = Array.from(byMonth.keys()).sort();
  const result: MonthlyPerformance[] = [];
  let prevClose = 0;
  for (const month of months) {
    const points = byMonth.get(month)!;
    const endValue = points[points.length - 1].close;
    const netFlows = points.reduce((s, p) => s + p.flow, 0);
    result.push({
      month,
      endValue,
      netFlows: Math.round(netFlows * 100) / 100,
      profit: Math.round((endValue - prevClose - netFlows) * 100) / 100,
      twr: timeWeightedReturn(points, prevClose),
    });
    prevClose = endValue;
  }
  return result.slice(-maxMonths);
}
