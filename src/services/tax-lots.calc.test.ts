import { describe, it, expect } from "vitest";
import type { TransactionType } from "@prisma/client";
import { computeTaxLots, costOf, takeFifo, type LotTransaction } from "./tax-lots.calc";

let nextId = 0;
function tx(
  date: string,
  type: TransactionType,
  assetId: string,
  shares: number,
  totalAmount: number
): LotTransaction {
  return {
    id: `t${nextId++}`,
    assetId,
    type,
    date,
    shares,
    pricePerShare: shares > 0 ? totalAmount / shares : null,
    totalAmount,
  };
}

const heldShares = (lots: { shares: number }[] = []) => lots.reduce((s, l) => s + l.shares, 0);

describe("takeFifo", () => {
  const lots = [
    { shares: 10, unitCost: 1, acquiredOn: "2024-01-01" },
    { shares: 10, unitCost: 2, acquiredOn: "2025-01-01" },
  ];

  it("takes the oldest lots first and splits the last one", () => {
    const { taken, left, missing } = takeFifo(lots, 15);
    expect(costOf(taken)).toBe(20);
    expect(left).toEqual([{ shares: 5, unitCost: 2, acquiredOn: "2025-01-01" }]);
    expect(missing).toBe(0);
    expect(lots[0].shares).toBe(10); // input untouched
  });

  it("reports what the lots cannot cover", () => {
    expect(takeFifo(lots, 25).missing).toBe(5);
  });
});

describe("computeTaxLots: buys and sales", () => {
  it("includes the purchase fee in the cost", () => {
    // 3 × 100 + 1.50 of commission.
    const { lots } = computeTaxLots([tx("2026-02-10", "BUY", "etf", 3, 301.5)]);
    expect(costOf(lots.get("etf")!)).toBeCloseTo(301.5, 10);
  });

  it("realizes the gain of a sale with FIFO", () => {
    const { lots, disposals } = computeTaxLots([
      tx("2025-01-01", "BUY", "a", 10, 1000),
      tx("2025-02-01", "BUY", "a", 10, 2000),
      tx("2025-03-01", "SELL", "a", 15, 3000),
    ]);
    expect(disposals).toHaveLength(1);
    expect(disposals[0]).toMatchObject({ proceeds: 3000, cost: 2000, gain: 1000, uncoveredShares: 0 });
    expect(costOf(lots.get("a")!)).toBe(1000);
  });

  it("assumes no gain on shares never recorded as bought, and says so", () => {
    const { disposals } = computeTaxLots([
      tx("2025-01-01", "BUY", "a", 5, 500),
      tx("2025-03-01", "SELL", "a", 10, 2000),
    ]);
    expect(disposals[0]).toMatchObject({ cost: 1500, gain: 500, uncoveredShares: 5 });
  });

  it("leaves no residue after selling fractional shares bought in parts", () => {
    const { lots } = computeTaxLots([
      tx("2025-01-01", "BUY", "a", 0.1, 10),
      tx("2025-01-02", "BUY", "a", 0.2, 20),
      tx("2025-01-03", "SELL", "a", 0.3, 40),
    ]);
    expect(lots.get("a")).toEqual([]);
  });

  it("ignores dividends and fees", () => {
    const { lots, disposals } = computeTaxLots([
      tx("2025-01-01", "BUY", "a", 1, 100),
      tx("2025-02-01", "DIVIDEND", "a", 0, 5),
      tx("2025-02-01", "FEE", "a", 0, 1),
    ]);
    expect(costOf(lots.get("a")!)).toBe(100);
    expect(disposals).toEqual([]);
  });
});

describe("computeTaxLots: transfers", () => {
  it("carries cost and date into the new fund without realizing a gain", () => {
    const { lots, disposals, unmatchedTransfers } = computeTaxLots([
      tx("2024-01-10", "BUY", "a", 10, 1000),
      tx("2025-06-01", "TRANSFER_OUT", "a", 10, 1500),
      tx("2025-06-04", "TRANSFER_IN", "b", 30, 1500),
    ]);
    expect(disposals).toEqual([]);
    expect(unmatchedTransfers).toEqual([]);
    expect(lots.get("a")).toEqual([]);
    const [lot] = lots.get("b")!;
    expect(lot.shares).toBeCloseTo(30, 10);
    expect(lot.acquiredOn).toBe("2024-01-10");
    expect(costOf([lot])).toBeCloseTo(1000, 10);
  });

  it("keeps the cost through a chain of transfers", () => {
    const { disposals } = computeTaxLots([
      tx("2024-01-10", "BUY", "a", 10, 1000),
      tx("2025-06-01", "TRANSFER_OUT", "a", 10, 1500),
      tx("2025-06-04", "TRANSFER_IN", "b", 30, 1500),
      tx("2025-07-01", "TRANSFER_OUT", "b", 30, 1600),
      tx("2025-07-04", "TRANSFER_IN", "c", 4, 1600),
      tx("2025-08-01", "SELL", "c", 4, 1700),
    ]);
    expect(disposals[0].gain).toBeCloseTo(700, 8);
  });

  it("queues transferred units by their original date", () => {
    // The transferred lot (2024) is older than the direct purchase (2025), so
    // it is sold first even though it arrived later.
    const { disposals } = computeTaxLots([
      tx("2024-01-10", "BUY", "a", 10, 1000),
      tx("2025-01-01", "BUY", "b", 10, 5000),
      tx("2025-06-01", "TRANSFER_OUT", "a", 10, 1500),
      tx("2025-06-04", "TRANSFER_IN", "b", 3, 1500),
      tx("2025-08-01", "SELL", "b", 3, 1500),
    ]);
    expect(disposals[0].cost).toBeCloseTo(1000, 8);
  });

  it("pairs simultaneous transfers by amount", () => {
    const { lots, unmatchedTransfers } = computeTaxLots([
      tx("2024-01-01", "BUY", "a", 10, 1000), // cost 100/share
      tx("2024-02-01", "BUY", "x", 10, 9000),
      tx("2025-06-01", "TRANSFER_OUT", "a", 10, 2000),
      tx("2025-06-01", "TRANSFER_OUT", "x", 10, 9500),
      tx("2025-06-03", "TRANSFER_IN", "b", 5, 9500.01),
      tx("2025-06-05", "TRANSFER_IN", "c", 5, 1999.99),
    ]);
    expect(unmatchedTransfers).toEqual([]);
    expect(costOf(lots.get("b")!)).toBeCloseTo(9000, 8);
    expect(costOf(lots.get("c")!)).toBeCloseTo(1000, 8);
  });

  it("splits one outgoing transfer across several funds", () => {
    const { lots, unmatchedTransfers } = computeTaxLots([
      tx("2024-01-01", "BUY", "a", 10, 1000),
      tx("2025-06-01", "TRANSFER_OUT", "a", 10, 2000),
      tx("2025-06-03", "TRANSFER_IN", "b", 5, 500),
      tx("2025-06-04", "TRANSFER_IN", "c", 5, 1500),
    ]);
    expect(unmatchedTransfers).toEqual([]);
    expect(costOf(lots.get("b")!)).toBeCloseTo(250, 8);
    expect(costOf(lots.get("c")!)).toBeCloseTo(750, 8);
  });

  it("handles both legs on the same day whatever their order", () => {
    const { lots, unmatchedTransfers } = computeTaxLots([
      tx("2024-01-01", "BUY", "a", 10, 1000),
      tx("2025-06-01", "TRANSFER_IN", "b", 5, 2000),
      tx("2025-06-01", "TRANSFER_OUT", "a", 10, 2000),
    ]);
    expect(unmatchedTransfers).toEqual([]);
    expect(costOf(lots.get("b")!)).toBeCloseTo(1000, 8);
  });

  it("enters a transfer from another broker at its value and reports it", () => {
    const { lots, unmatchedTransfers } = computeTaxLots([
      tx("2025-06-03", "TRANSFER_IN", "b", 5, 500),
    ]);
    expect(costOf(lots.get("b")!)).toBe(500);
    expect(unmatchedTransfers).toMatchObject([{ assetId: "b", direction: "IN", amount: 500 }]);
  });

  it("does not pair transfers too far apart", () => {
    const { lots, unmatchedTransfers } = computeTaxLots([
      tx("2024-01-01", "BUY", "a", 10, 1000),
      tx("2025-01-01", "TRANSFER_OUT", "a", 10, 2000),
      tx("2025-06-01", "TRANSFER_IN", "b", 5, 2000),
    ]);
    expect(costOf(lots.get("b")!)).toBe(2000);
    expect(unmatchedTransfers.map((u) => u.direction).sort()).toEqual(["IN", "OUT"]);
  });

  it("conserves cost and shares over a mixed history", () => {
    const txns = [
      tx("2024-03-11", "BUY", "a", 12.3457, 1234.56),
      tx("2024-04-15", "BUY", "b", 0.8765, 2345.67),
      tx("2025-02-10", "TRANSFER_OUT", "b", 0.8765, 2460),
      tx("2025-02-13", "TRANSFER_IN", "a", 22.36, 2460.01),
      tx("2025-04-07", "TRANSFER_OUT", "a", 2.5, 277.8),
      tx("2025-04-10", "TRANSFER_IN", "c", 7.1, 277.8),
      tx("2025-06-16", "SELL", "a", 9, 1012.3),
    ];
    const { lots, disposals, unmatchedTransfers } = computeTaxLots(txns);
    const open = [...lots.values()].reduce((s, l) => s + costOf(l), 0);
    expect(open + disposals[0].cost).toBeCloseTo(1234.56 + 2345.67, 6);
    expect(heldShares(lots.get("a"))).toBeCloseTo(12.3457 + 22.36 - 2.5 - 9, 8);
    expect(unmatchedTransfers).toEqual([]);
  });
});
