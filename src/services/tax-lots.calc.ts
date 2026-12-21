// Pure tax-lot accounting across the whole investments portfolio.
//
// Spanish rules for investment funds (art. 94 LIRPF): moving money between
// funds (traspaso) is not a taxable sale, and the units received keep the
// acquisition date and cost of the units given up. Cost basis therefore cannot
// be worked out one asset at a time: this module walks every transaction of
// the user together and carries the lots along with each transfer.
//
// No database or framework dependencies, and safe to import from client code.

import type { TransactionType } from "@prisma/client";

export interface LotTransaction {
  id: string;
  assetId: string;
  type: TransactionType;
  date: string; // YYYY-MM-DD
  shares: number;
  pricePerShare: number | null;
  /** Cash moved: fees included in a buy, already deducted from a sale. */
  totalAmount: number;
}

/** Units bought on one day at one cost, still held. */
export interface TaxLot {
  shares: number;
  unitCost: number;
  /** Original purchase date, kept through transfers. */
  acquiredOn: string; // YYYY-MM-DD
}

/** The tax outcome of one sale. */
export interface Disposal {
  transactionId: string;
  assetId: string;
  date: string;
  shares: number;
  proceeds: number;
  cost: number;
  gain: number;
  /** Shares sold beyond what was recorded as bought; no gain assumed on them. */
  uncoveredShares: number;
}

/** A transfer leg whose counterpart is not recorded. */
export interface UnmatchedTransfer {
  transactionId: string;
  assetId: string;
  date: string;
  direction: "IN" | "OUT";
  /** Part of the transfer without a counterpart. */
  amount: number;
}

export interface TaxLotsResult {
  /** Open lots per asset, oldest acquisition first. */
  lots: Map<string, TaxLot[]>;
  /** Sales in chronological order. */
  disposals: Disposal[];
  unmatchedTransfers: UnmatchedTransfer[];
}

/** Longest gap between the two legs of a transfer. They settle within days. */
export const TRANSFER_WINDOW_DAYS = 30;

const DAY_MS = 86_400_000;
/** Shares are stored with 8 decimals; anything below is floating-point noise. */
const SHARE_EPSILON = 1e-8;
/** Differences this small in shares are broker rounding, not missing data. */
const UNCOVERED_SHARES_TOLERANCE = 1e-4;

/** Both legs report the same amount, give or take rounding. */
function amountTolerance(amount: number): number {
  return Math.max(0.05, amount * 0.001);
}

/** Money that left a fund and has not reached the next one yet. */
interface TransitEntry {
  transactionId: string;
  assetId: string;
  date: string;
  remaining: number;
  lots: TaxLot[];
}

/**
 * Processing order within a day: units must exist before they are moved, and a
 * transfer must leave one fund before it reaches the next.
 */
const SAME_DAY_ORDER: Record<TransactionType, number> = {
  BUY: 0,
  TRANSFER_OUT: 1,
  TRANSFER_IN: 2,
  SELL: 3,
  DIVIDEND: 4,
  FEE: 4,
};

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
}

function sharesOf(lots: TaxLot[]): number {
  return lots.reduce((sum, l) => sum + l.shares, 0);
}

/** Total acquisition cost of a set of lots. */
export function costOf(lots: TaxLot[]): number {
  return lots.reduce((sum, l) => sum + l.shares * l.unitCost, 0);
}

/**
 * Splits `lots` (oldest first) at `shares`, FIFO. Does not mutate the input.
 * `missing` is the number of shares the lots could not cover.
 */
export function takeFifo(
  lots: TaxLot[],
  shares: number
): { taken: TaxLot[]; left: TaxLot[]; missing: number } {
  const taken: TaxLot[] = [];
  const left: TaxLot[] = [];
  let pending = shares;

  for (const lot of lots) {
    const used = pending > SHARE_EPSILON ? Math.min(lot.shares, pending) : 0;
    pending -= used;
    if (used > 0) taken.push({ ...lot, shares: used });
    if (lot.shares - used > SHARE_EPSILON) left.push({ ...lot, shares: lot.shares - used });
  }

  return { taken, left, missing: pending > SHARE_EPSILON ? pending : 0 };
}

/**
 * Moves `fraction` of a transit entry into `inShares` units of the destination
 * fund. Total cost and dates are kept; only the unit count changes.
 */
function landTransfer(entry: TransitEntry, fraction: number, inShares: number): TaxLot[] {
  const ratio = inShares / (sharesOf(entry.lots) * fraction);
  const landed = entry.lots.map((l) => ({
    shares: l.shares * fraction * ratio,
    unitCost: l.unitCost / ratio,
    acquiredOn: l.acquiredOn,
  }));
  entry.lots = entry.lots.map((l) => ({ ...l, shares: l.shares * (1 - fraction) }));
  entry.remaining *= 1 - fraction;
  return landed;
}

/**
 * Rebuilds the open tax lots and the taxable sales from every investment
 * transaction of a user.
 *
 * `transactions` must come in processing order (date, then creation).
 *
 * The two legs of a transfer are not linked in the data, so each TRANSFER_IN
 * is paired with the recent TRANSFER_OUT closest in amount. When none matches,
 * it draws on whatever is in transit, oldest first (split or merged transfers).
 * Money with no origin at all, e.g. a transfer from another broker, enters at
 * its transfer value and is reported in `unmatchedTransfers`.
 */
export function computeTaxLots(transactions: LotTransaction[]): TaxLotsResult {
  const lots = new Map<string, TaxLot[]>();
  const disposals: Disposal[] = [];
  const unmatchedTransfers: UnmatchedTransfer[] = [];
  let transit: TransitEntry[] = [];

  // Sort is stable, so creation order still breaks the remaining ties.
  const ordered = [...transactions].sort((a, b) =>
    a.date === b.date
      ? SAME_DAY_ORDER[a.type] - SAME_DAY_ORDER[b.type]
      : a.date < b.date
        ? -1
        : 1
  );

  const add = (assetId: string, added: TaxLot[]) => {
    // Transferred units queue by their original date, not by arrival.
    const all = [...(lots.get(assetId) ?? []), ...added.filter((l) => l.shares > SHARE_EPSILON)];
    all.sort((a, b) => (a.acquiredOn < b.acquiredOn ? -1 : a.acquiredOn > b.acquiredOn ? 1 : 0));
    lots.set(assetId, all);
  };

  /** Takes shares out of an asset; uncovered ones carry the operation's price. */
  const remove = (t: LotTransaction) => {
    const { taken, left, missing } = takeFifo(lots.get(t.assetId) ?? [], t.shares);
    lots.set(t.assetId, left);
    if (missing > 0) {
      taken.push({ shares: missing, unitCost: t.totalAmount / t.shares, acquiredOn: t.date });
    }
    return { taken, missing: missing > UNCOVERED_SHARES_TOLERANCE ? missing : 0 };
  };

  for (const t of ordered) {
    if (t.shares <= 0) continue; // dividends, fees and malformed rows

    switch (t.type) {
      case "BUY": {
        const cost = t.totalAmount > 0 ? t.totalAmount : t.shares * (t.pricePerShare ?? 0);
        add(t.assetId, [{ shares: t.shares, unitCost: cost / t.shares, acquiredOn: t.date }]);
        break;
      }

      case "SELL": {
        const { taken, missing } = remove(t);
        const cost = costOf(taken);
        disposals.push({
          transactionId: t.id,
          assetId: t.assetId,
          date: t.date,
          shares: t.shares,
          proceeds: t.totalAmount,
          cost,
          gain: t.totalAmount - cost,
          uncoveredShares: missing,
        });
        break;
      }

      case "TRANSFER_OUT": {
        const { taken } = remove(t);
        transit.push({
          transactionId: t.id,
          assetId: t.assetId,
          date: t.date,
          remaining: t.totalAmount,
          lots: taken,
        });
        break;
      }

      case "TRANSFER_IN": {
        const candidates = transit.filter(
          (e) => e.assetId !== t.assetId && daysBetween(e.date, t.date) <= TRANSFER_WINDOW_DAYS
        );
        const tolerance = amountTolerance(t.totalAmount);
        const distance = (e: TransitEntry) => Math.abs(e.remaining - t.totalAmount);
        const match = candidates
          .filter((e) => distance(e) <= tolerance)
          .reduce<TransitEntry | null>(
            (best, e) => (best === null || distance(e) < distance(best) ? e : best),
            null
          );

        if (match) {
          add(t.assetId, landTransfer(match, 1, t.shares));
          transit = transit.filter((e) => e !== match);
          break;
        }

        let pending = t.totalAmount;
        for (const entry of candidates) {
          if (pending <= tolerance) break;
          if (entry.remaining <= 0) continue;
          const used = Math.min(entry.remaining, pending);
          add(
            t.assetId,
            landTransfer(entry, used / entry.remaining, (t.shares * used) / t.totalAmount)
          );
          pending -= used;
        }
        transit = transit.filter((e) => e.remaining > amountTolerance(0));

        if (pending > tolerance || t.totalAmount <= 0) {
          const share = t.totalAmount > 0 ? pending / t.totalAmount : 1;
          add(t.assetId, [
            {
              shares: t.shares * share,
              unitCost: t.totalAmount > 0 ? t.totalAmount / t.shares : (t.pricePerShare ?? 0),
              acquiredOn: t.date,
            },
          ]);
          unmatchedTransfers.push({
            transactionId: t.id,
            assetId: t.assetId,
            date: t.date,
            direction: "IN",
            amount: pending,
          });
        }
        break;
      }

      case "DIVIDEND":
      case "FEE":
        break;
    }
  }

  for (const entry of transit) {
    unmatchedTransfers.push({
      transactionId: entry.transactionId,
      assetId: entry.assetId,
      date: entry.date,
      direction: "OUT",
      amount: entry.remaining,
    });
  }

  return { lots, disposals, unmatchedTransfers };
}
