import { describe, it, expect, vi, beforeEach } from "vitest";
import type { AssetClass, TransactionType } from "@prisma/client";

const state = vi.hoisted(() => ({
  transactions: [] as object[],
  holdings: { funds: [], etfs: [], stocks: [], pensions: [] } as Record<string, object[]>,
}));

vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/scoped-db", () => ({
  scopedDb: () => ({ transaction: { findMany: async () => state.transactions } }),
}));
vi.mock("./portfolio.service", () => ({
  getPortfolioData: async () => ({ holdings: state.holdings }),
}));

const { getTaxReport } = await import("./tax-report.service");

const TODAY = new Date("2026-06-15T10:00:00Z");

let nextId = 0;
function tx(
  date: string,
  type: TransactionType,
  assetId: string,
  shares: number,
  totalAmount: number,
  category: AssetClass = "FUND"
) {
  return {
    id: `t${nextId++}`,
    assetId,
    type,
    date: new Date(`${date}T00:00:00Z`),
    shares,
    pricePerShare: shares > 0 ? totalAmount / shares : null,
    totalAmount,
    asset: { name: `Asset ${assetId}`, category },
  };
}

const holding = (assetId: string, shares: number, price: number, manualPricing = false) => ({
  assetId,
  name: `Asset ${assetId}`,
  shares,
  currentPrice: price,
  marketValue: shares * price,
  manualPricing,
});

describe("getTaxReport", () => {
  beforeEach(() => {
    state.transactions = [];
    state.holdings = { funds: [], etfs: [], stocks: [], pensions: [] };
  });

  it("groups sales and dividends by year and always includes the running one", async () => {
    state.transactions = [
      tx("2024-01-01", "BUY", "a", 20, 2000),
      tx("2025-03-01", "SELL", "a", 5, 800),
      tx("2025-09-01", "SELL", "a", 5, 900),
      tx("2025-10-01", "DIVIDEND", "a", 0, 100),
    ];
    const { current, previous } = await getTaxReport("user", TODAY);

    expect(current).toEqual({ year: 2026, netGains: 0, dividends: 0, tax: 0, sales: [] });
    expect(previous).toHaveLength(1);
    expect(previous[0]).toMatchObject({ year: 2025, netGains: 700, dividends: 100 });
    expect(previous[0].tax).toBeCloseTo(800 * 0.19, 8);
    expect(previous[0].sales.map((s) => s.date)).toEqual(["2025-09-01", "2025-03-01"]);
  });

  it("does not count a transfer as a sale and carries its cost to the new fund", async () => {
    state.transactions = [
      tx("2025-01-01", "BUY", "a", 10, 1000),
      tx("2026-02-01", "TRANSFER_OUT", "a", 10, 1500),
      tx("2026-02-04", "TRANSFER_IN", "b", 30, 1500),
    ];
    state.holdings.funds = [holding("b", 30, 60)];
    const report = await getTaxReport("user", TODAY);

    expect(report.current.sales).toEqual([]);
    expect(report.positions).toHaveLength(1);
    expect(report.positions[0].cost).toBeCloseTo(1000, 8);
    expect(report.latentGain).toBeCloseTo(800, 8);
    expect(report.latentTax).toBeCloseTo(152, 8);
    expect(report.warnings).toEqual([]);
  });

  it("taxes the latent gain on top of what the year already realized", async () => {
    state.transactions = [
      tx("2025-01-01", "BUY", "a", 10, 10_000),
      tx("2026-02-01", "SELL", "a", 5, 11_000), // gain 6,000: fills the 19% bracket
    ];
    state.holdings.funds = [holding("a", 5, 1200)];
    const report = await getTaxReport("user", TODAY);

    expect(report.current.tax).toBeCloseTo(1140, 8);
    expect(report.latentGain).toBeCloseTo(1000, 8);
    expect(report.latentTax).toBeCloseTo(210, 8);
  });

  it("leaves pension plans out", async () => {
    state.transactions = [
      tx("2024-01-01", "BUY", "p", 10, 1000, "PENSION"),
      tx("2026-01-10", "SELL", "p", 5, 900, "PENSION"),
    ];
    state.holdings.pensions = [holding("p", 5, 200)];
    const report = await getTaxReport("user", TODAY);

    expect(report.current.sales).toEqual([]);
    expect(report.positions).toEqual([]);
    expect(report.latentGain).toBe(0);
  });

  it("offers no price for assets valued by hand", async () => {
    state.transactions = [tx("2025-01-01", "BUY", "a", 10, 1000)];
    state.holdings.funds = [holding("a", 10, 100, true)];
    expect((await getTaxReport("user", TODAY)).positions[0].price).toBeNull();
  });

  it("warns about transfers with a missing leg, but not one still settling", async () => {
    state.transactions = [
      tx("2025-01-01", "BUY", "a", 30, 3000),
      tx("2025-06-01", "TRANSFER_OUT", "a", 10, 1500), // arrival never recorded
      tx("2026-03-01", "TRANSFER_IN", "b", 5, 700), // from another broker
      tx("2026-06-12", "TRANSFER_OUT", "a", 10, 1600), // three days ago
    ];
    const { warnings } = await getTaxReport("user", TODAY);
    expect(warnings.map((w) => [w.assetName, w.direction, w.amount])).toEqual(
      expect.arrayContaining([
        ["Asset a", "OUT", 1500],
        ["Asset b", "IN", 700],
      ])
    );
    expect(warnings).toHaveLength(2);
  });

  it("flags a sale with more shares than were recorded as bought", async () => {
    state.transactions = [
      tx("2025-01-01", "BUY", "a", 5, 500),
      tx("2026-03-01", "SELL", "a", 10, 2000),
    ];
    expect((await getTaxReport("user", TODAY)).current.sales[0].incomplete).toBe(true);
  });
});
