import { describe, it, expect } from "vitest";
import type { TransactionType } from "@prisma/client";
import {
  computePortfolioHistory,
  type HistoryTransaction,
  type HistoryPrice,
} from "./portfolio-history.calc";

function tx(
  date: string,
  assetId: string,
  type: TransactionType,
  shares: number,
  totalAmount: number,
  pricePerShare: number | null = shares > 0 ? totalAmount / shares : null
): HistoryTransaction {
  return { date, assetId, type, shares, totalAmount, pricePerShare };
}

function px(date: string, assetId: string, close: number): HistoryPrice {
  return { date, assetId, close };
}

const NONE = new Set<string>();

describe("computePortfolioHistory", () => {
  it("returns an empty series without transactions or prices", () => {
    expect(computePortfolioHistory([], [px("2026-01-01", "a", 1)], NONE)).toEqual([]);
    expect(computePortfolioHistory([tx("2026-01-01", "a", "BUY", 1, 10)], [], NONE)).toEqual([]);
  });

  it("starts on the first transaction, not on the first price", () => {
    const h = computePortfolioHistory(
      [tx("2026-01-03", "a", "BUY", 10, 100)],
      [px("2026-01-01", "a", 9), px("2026-01-02", "a", 9.5), px("2026-01-03", "a", 10), px("2026-01-04", "a", 11)],
      NONE
    );
    expect(h.map((p) => p.date)).toEqual(["2026-01-03", "2026-01-04"]);
    expect(h.map((p) => p.close)).toEqual([100, 110]);
  });

  it("values shares at the last known close and forward-fills gaps", () => {
    const h = computePortfolioHistory(
      [tx("2026-01-01", "a", "BUY", 10, 100), tx("2026-01-01", "b", "BUY", 5, 50)],
      [px("2026-01-01", "a", 10), px("2026-01-01", "b", 10), px("2026-01-02", "a", 12)],
      NONE
    );
    // b has no close on the 2nd, so its 10 carries forward.
    expect(h.at(-1)).toMatchObject({ date: "2026-01-02", close: 120 + 50 });
  });

  it("tracks external flows and cumulative net invested", () => {
    const h = computePortfolioHistory(
      [
        tx("2026-01-01", "a", "BUY", 10, 100),
        tx("2026-01-02", "a", "BUY", 10, 110),
        tx("2026-01-03", "a", "SELL", 5, 60),
        tx("2026-01-03", "a", "DIVIDEND", 0, 4, 0),
        tx("2026-01-04", "a", "FEE", 0, 2, 0),
      ],
      [
        px("2026-01-01", "a", 10),
        px("2026-01-02", "a", 11),
        px("2026-01-03", "a", 12),
        px("2026-01-04", "a", 12),
      ],
      NONE
    );
    expect(h.map((p) => p.flow)).toEqual([100, 110, -64, 2]);
    expect(h.map((p) => p.invested)).toEqual([100, 210, 146, 148]);
    expect(h.at(-1)!.close).toBe(15 * 12);
  });

  it("treats a matched traspaso as internal and keeps the money in transit", () => {
    const h = computePortfolioHistory(
      [
        tx("2026-01-01", "a", "BUY", 10, 100),
        tx("2026-01-05", "a", "TRANSFER_OUT", 10, 120),
        tx("2026-01-07", "b", "TRANSFER_IN", 24, 120),
      ],
      [
        px("2026-01-01", "a", 10),
        px("2026-01-05", "a", 12),
        px("2026-01-06", "a", 12),
        px("2026-01-07", "b", 5),
      ],
      NONE
    );
    const byDate = Object.fromEntries(h.map((p) => [p.date, p]));
    expect(byDate["2026-01-06"].close).toBe(120); // in transit, no dip
    expect(byDate["2026-01-07"].close).toBe(120);
    expect(h.map((p) => p.flow)).toEqual([100, 0, 0, 0]);
    expect(h.at(-1)!.invested).toBe(100);
  });

  it("counts a TRANSFER_IN with no prior TRANSFER_OUT as new money", () => {
    const h = computePortfolioHistory(
      [tx("2026-01-01", "b", "TRANSFER_IN", 10, 100)],
      [px("2026-01-01", "b", 10)],
      NONE
    );
    expect(h[0]).toMatchObject({ flow: 100, invested: 100, close: 100 });
  });

  it("values manual-pricing assets at FIFO cost basis, matching the holding", () => {
    // Lots: 10 @ 10, 10 @ 20. Selling 15 FIFO leaves 5 @ 20 = 100.
    // (Average cost would give 5 × 15 = 75.)
    const h = computePortfolioHistory(
      [
        tx("2026-01-01", "m", "BUY", 10, 100),
        tx("2026-01-02", "m", "BUY", 10, 200),
        tx("2026-01-03", "m", "SELL", 15, 250),
      ],
      [px("2026-01-01", "other", 1)],
      new Set(["m"])
    );
    expect(h.at(-1)!.close).toBe(100);
  });

  it("values a priced asset at cost until its first close exists", () => {
    const h = computePortfolioHistory(
      [tx("2026-01-01", "a", "BUY", 10, 100)],
      [px("2026-01-03", "a", 11)],
      NONE
    );
    expect(h.map((p) => p.close)).toEqual([100, 110]);
  });

  it("drops fully sold positions from the value", () => {
    const h = computePortfolioHistory(
      [tx("2026-01-01", "a", "BUY", 10, 100), tx("2026-01-02", "a", "SELL", 10, 120)],
      [px("2026-01-01", "a", 10), px("2026-01-02", "a", 12), px("2026-01-03", "a", 15)],
      NONE
    );
    expect(h.map((p) => p.close)).toEqual([100, 0, 0]);
  });
});
