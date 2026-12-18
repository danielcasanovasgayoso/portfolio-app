// Pure portfolio value history for the investments domain.
//
// No database or framework dependencies, so the walk over transactions and
// prices can be unit-tested in isolation. portfolio.service.ts loads the rows
// and hands them to `computePortfolioHistory`.

import type { TransactionType } from "@prisma/client";

/** Minimal transaction shape needed to rebuild the portfolio over time. */
export interface HistoryTransaction {
  assetId: string;
  type: TransactionType;
  date: string; // YYYY-MM-DD
  shares: number;
  pricePerShare: number | null;
  totalAmount: number;
}

/** A daily close for one asset. */
export interface HistoryPrice {
  assetId: string;
  date: string; // YYYY-MM-DD
  close: number;
}

export interface PortfolioHistoryPoint {
  date: string; // YYYY-MM-DD
  /** Market value of the portfolio at the end of the day. */
  close: number;
  /**
   * Net external cash flow on this day, from the portfolio's point of view:
   * positive = money put in, negative = money taken out.
   */
  flow: number;
  /** Cumulative net external cash flows up to and including this day. */
  invested: number;
}

interface Lot {
  shares: number;
  unitCost: number;
}

/**
 * The external cash flow a transaction represents for the portfolio as a
 * whole. Transfers between funds are internal and handled separately, because
 * only the part of a TRANSFER_IN that no earlier TRANSFER_OUT covers comes from
 * outside.
 *
 * - BUY      → money in
 * - SELL     → money out (proceeds)
 * - DIVIDEND → money out (cash paid to the investor)
 * - FEE      → money in that buys nothing (a cost borne by the portfolio)
 */
function externalFlow(type: TransactionType, amount: number): number {
  switch (type) {
    case "BUY":
    case "FEE":
      return amount;
    case "SELL":
    case "DIVIDEND":
      return -amount;
    default:
      return 0;
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Removes `shares` from the oldest lots first. Mutates `lots`. */
function consumeFifo(lots: Lot[], shares: number): void {
  let remaining = shares;
  while (remaining > 0 && lots.length > 0) {
    const lot = lots[0];
    if (lot.shares <= remaining) {
      remaining -= lot.shares;
      lots.shift();
    } else {
      lot.shares -= remaining;
      remaining = 0;
    }
  }
}

function lotsCost(lots: Lot[] | undefined): number {
  if (!lots) return 0;
  return lots.reduce((sum, l) => sum + l.shares * l.unitCost, 0);
}

/**
 * Rebuilds the investments portfolio day by day from its transactions and
 * price history.
 *
 * `transactions` MUST be in processing order (date ascending, then creation
 * order), mirroring the FIFO order used for holdings.
 *
 * Valuation per asset and day:
 * - manual-pricing assets → FIFO cost basis (the same figure the holding shows)
 * - priced assets → shares × last known close
 * - priced assets with no close yet → FIFO cost basis, which avoids a phantom
 *   jump on the first day with price data
 *
 * A TRANSFER_OUT leaves the portfolio "in transit" until the matching
 * TRANSFER_IN lands, so the value does not dip while a traspaso settles.
 *
 * The series starts on the first transaction date: prices fetched for dates
 * before the first purchase would only add a run of zeros.
 */
export function computePortfolioHistory(
  transactions: HistoryTransaction[],
  prices: HistoryPrice[],
  manualAssetIds: ReadonlySet<string>
): PortfolioHistoryPoint[] {
  if (transactions.length === 0 || prices.length === 0) return [];

  const firstTxnDate = transactions.reduce(
    (min, t) => (t.date < min ? t.date : min),
    transactions[0].date
  );

  // Price lookup by date, and the date grid (price dates ∪ transaction dates).
  const dateSet = new Set<string>();
  const pricesByDate = new Map<string, HistoryPrice[]>();
  for (const p of prices) {
    if (!pricesByDate.has(p.date)) pricesByDate.set(p.date, []);
    pricesByDate.get(p.date)!.push(p);
    dateSet.add(p.date);
  }

  const txnsByDate = new Map<string, HistoryTransaction[]>();
  for (const t of transactions) {
    if (!txnsByDate.has(t.date)) txnsByDate.set(t.date, []);
    txnsByDate.get(t.date)!.push(t);
    dateSet.add(t.date);
  }

  const sortedDates = Array.from(dateSet).sort();

  const shares = new Map<string, number>();
  const lots = new Map<string, Lot[]>();
  const lastPrice = new Map<string, number>();
  let inTransit = 0;
  let invested = 0;
  const result: PortfolioHistoryPoint[] = [];

  for (const date of sortedDates) {
    // Prices are recorded even before the first transaction so that an asset
    // bought later already has a last known close.
    for (const p of pricesByDate.get(date) ?? []) {
      lastPrice.set(p.assetId, p.close);
    }

    let flow = 0;
    for (const t of txnsByDate.get(date) ?? []) {
      const held = shares.get(t.assetId) ?? 0;
      const assetLots = lots.get(t.assetId) ?? [];
      lots.set(t.assetId, assetLots);

      switch (t.type) {
        case "BUY":
        case "TRANSFER_IN": {
          const unitCost =
            t.pricePerShare && t.pricePerShare > 0
              ? t.pricePerShare
              : t.shares > 0
                ? t.totalAmount / t.shares
                : 0;
          if (t.shares > 0) assetLots.push({ shares: t.shares, unitCost });
          shares.set(t.assetId, held + t.shares);
          if (t.type === "TRANSFER_IN") {
            // Only the part not covered by money already in transit is new.
            const covered = Math.min(inTransit, t.totalAmount);
            inTransit -= covered;
            flow += t.totalAmount - covered;
          }
          break;
        }
        case "SELL":
        case "TRANSFER_OUT": {
          consumeFifo(assetLots, t.shares);
          shares.set(t.assetId, held - t.shares);
          if (t.type === "TRANSFER_OUT") inTransit += t.totalAmount;
          break;
        }
        case "DIVIDEND":
        case "FEE":
          // No effect on shares or cost basis.
          break;
      }

      flow += externalFlow(t.type, t.totalAmount);
    }

    if (date < firstTxnDate) continue;

    let value = inTransit;
    for (const [assetId, held] of shares) {
      if (held <= 0) continue;
      const price = lastPrice.get(assetId);
      if (manualAssetIds.has(assetId) || price === undefined) {
        value += lotsCost(lots.get(assetId));
      } else {
        value += held * price;
      }
    }

    invested += flow;
    result.push({
      date,
      close: round2(value),
      flow: round2(flow),
      invested: round2(invested),
    });
  }

  return result;
}
