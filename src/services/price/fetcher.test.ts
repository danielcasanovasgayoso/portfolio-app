import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  persistAssetPrice: vi.fn(),
  fetchBatchRealTimePrices: vi.fn(),
  fetchHistoricalPrices: vi.fn(),
}));

vi.mock("@/lib/scoped-db", () => ({ scopedDb: vi.fn() }));
vi.mock("../settings.service", () => ({
  getSettings: async () => ({
    eodhdApiKey: "k",
    priceUpdateEnabled: true,
    priceCacheDurationMin: 60,
  }),
}));
vi.mock("../holdings.service", () => ({
  recalculateHoldings: vi.fn(),
  updateHoldingMarketValue: vi.fn(),
}));
vi.mock("./cache", () => ({ getCachedPrices: async () => new Map() }));
vi.mock("./ticker-resolver", () => ({ resolveAssetTicker: vi.fn() }));
vi.mock("./internal", () => ({
  getActiveTradedAssets: async () => [
    { assetId: "etf", ticker: "ETF.XETRA" },
    { assetId: "pension", ticker: "PLAN.F" },
  ],
  persistAssetPrice: mocks.persistAssetPrice,
  todayDate: () => new Date("2026-12-21T00:00:00Z"),
}));
vi.mock("@/lib/eodhd", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/eodhd")>()),
  fetchBatchRealTimePrices: mocks.fetchBatchRealTimePrices,
  fetchHistoricalPrices: mocks.fetchHistoricalPrices,
}));

const { refreshAllPrices } = await import("./fetcher");

describe("refreshAllPrices", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // The pension plan has no live quote, so the batch leaves it out.
    mocks.fetchBatchRealTimePrices.mockResolvedValue(
      new Map([["ETF.XETRA", { open: 52, high: 54, low: 51, close: 53, volume: 1 }]])
    );
    mocks.fetchHistoricalPrices.mockResolvedValue([
      { date: "2026-12-16", open: 12, high: 12, low: 12, close: 12, volume: 0 },
      { date: "2026-12-18", open: 12.5, high: 12.5, low: 12.5, close: 12.5, volume: 0 },
    ]);
  });

  it("falls back to the last end-of-day close, stored under its own date", async () => {
    const result = await refreshAllPrices("user");

    expect(result).toMatchObject({ success: true, updated: 2, errors: [] });
    const writes = Object.fromEntries(
      mocks.persistAssetPrice.mock.calls.map(([w]) => [w.assetId, w])
    );
    expect(writes.etf.priceDate).toEqual(new Date("2026-12-21T00:00:00Z"));
    expect(writes.pension.close).toBe(12.5);
    expect(writes.pension.priceDate).toEqual(new Date("2026-12-18T00:00:00Z"));
  });
});
