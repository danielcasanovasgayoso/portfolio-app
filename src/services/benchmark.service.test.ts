import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  benchmarkIsin: null as string | null,
  assets: [] as { isin: string; ticker: string | null; name: string; manualPricing: boolean }[],
  fetchHistoricalPrices: vi.fn(),
  storedPrices: vi.fn(),
}));

vi.mock("./settings.service", () => ({
  getSettings: async () => ({ eodhdApiKey: "key", benchmarkIsin: mocks.benchmarkIsin }),
}));
vi.mock("@/lib/scoped-db", () => ({
  scopedDb: () => ({
    asset: {
      findMany: async () =>
        mocks.assets
          .filter((a) => !a.manualPricing && a.ticker !== null)
          .sort((a, b) => a.name.localeCompare(b.name)),
    },
  }),
}));
vi.mock("@/lib/db", () => ({ db: { price: { findMany: mocks.storedPrices } } }));
vi.mock("@/lib/eodhd", () => ({ fetchHistoricalPrices: mocks.fetchHistoricalPrices }));

const { defaultBenchmark, resolveBenchmark, getBenchmarkOptions, getBenchmarkSeries } =
  await import("./benchmark.service");

const vanguard = {
  isin: "IE00B03HD191",
  ticker: "IE00B03HD191.EUFUND",
  name: "Vanguard Global Stock Index Fund EUR Acc",
  manualPricing: false,
};

describe("benchmark choice", () => {
  it("defaults to MSCI World, overridable by environment", () => {
    expect(defaultBenchmark("")).toEqual({ symbol: "IWDA.AS", name: "MSCI World (IWDA)" });
    expect(defaultBenchmark(" VWCE.XETRA ")).toEqual({ symbol: "VWCE.XETRA", name: "VWCE.XETRA" });
  });

  it("uses the chosen asset's ticker and name over the default", () => {
    expect(resolveBenchmark(vanguard, "VWCE.XETRA")).toEqual({
      symbol: "IE00B03HD191.EUFUND",
      name: "Vanguard Global Stock Index Fund EUR Acc",
    });
    expect(resolveBenchmark(null, "")).toEqual(defaultBenchmark(""));
  });
});

describe("getBenchmarkSeries", () => {
  beforeEach(() => {
    vi.stubEnv("BENCHMARK_SYMBOL", "");
    mocks.benchmarkIsin = null;
    mocks.assets = [
      vanguard,
      { isin: "MANUAL-1", ticker: null, name: "Pension plan", manualPricing: true },
    ];
    mocks.storedPrices.mockReset();
    mocks.storedPrices.mockResolvedValue([]);
    mocks.fetchHistoricalPrices.mockReset();
    mocks.fetchHistoricalPrices.mockResolvedValue([
      { date: "2026-01-03", close: 11, adjusted_close: 0 },
      { date: "2026-01-02", close: 10, adjusted_close: 10 },
    ]);
  });

  it("offers only assets with a price feed", async () => {
    expect(await getBenchmarkOptions("user")).toEqual([
      { isin: vanguard.isin, ticker: vanguard.ticker, name: vanguard.name },
    ]);
  });

  it("fetches the chosen fund and names the series after it", async () => {
    mocks.benchmarkIsin = vanguard.isin;
    const result = await getBenchmarkSeries("user", "2026-01-02");

    expect(mocks.fetchHistoricalPrices.mock.calls[0][0]).toBe("IE00B03HD191.EUFUND");
    expect(result).toEqual({
      name: vanguard.name,
      series: [
        { date: "2026-01-02", close: 10 },
        { date: "2026-01-03", close: 11 },
      ],
    });
  });

  it("falls back to the default index when the chosen asset is gone", async () => {
    mocks.benchmarkIsin = "IE00GONE0000";
    const result = await getBenchmarkSeries("user", "2026-01-02");

    expect(mocks.fetchHistoricalPrices.mock.calls[0][0]).toBe("IWDA.AS");
    expect(result?.name).toBe("MSCI World (IWDA)");
  });

  it("extends the series back with the prices stored for the asset", async () => {
    mocks.benchmarkIsin = vanguard.isin;
    mocks.storedPrices.mockResolvedValue([
      { date: new Date("2024-03-04T00:00:00Z"), close: 4 },
      { date: new Date("2026-01-02T00:00:00Z"), close: 10 },
    ]);
    const result = await getBenchmarkSeries("user", "2024-03-04");

    expect(mocks.storedPrices.mock.calls[0][0].where).toEqual({
      asset: { userId: "user", ticker: vanguard.ticker },
      date: { gte: new Date("2024-02-26T00:00:00Z") },
    });
    expect(result?.series).toEqual([
      { date: "2024-03-04", close: 4 },
      { date: "2026-01-02", close: 10 },
      { date: "2026-01-03", close: 11 },
    ]);
  });

  it("uses the stored prices alone when the provider fails", async () => {
    mocks.fetchHistoricalPrices.mockRejectedValue(new Error("network"));
    mocks.storedPrices.mockResolvedValue([
      { date: new Date("2026-01-02T00:00:00Z"), close: 10 },
    ]);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await getBenchmarkSeries("user", "2026-01-02"))?.series).toHaveLength(1);
  });

  it("returns null instead of failing when prices are unavailable", async () => {
    mocks.fetchHistoricalPrices.mockRejectedValue(new Error("network"));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await getBenchmarkSeries("user", "2026-01-02")).toBeNull();
  });
});
