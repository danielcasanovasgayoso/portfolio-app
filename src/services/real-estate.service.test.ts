import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const day = (d: string) => new Date(`${d}T00:00:00Z`);

// Appraised in September, bought in October, no mortgage, half owned.
const property = {
  purchaseDate: day("2020-03-15"),
  purchasePrice: 100_000,
  vatRate: 0,
  transferTaxRate: 0,
  purchaseCosts: 0,
  owners: [{ isSelf: true, sharePct: 50 }],
  valuations: [
    { date: day("2020-02-01"), value: 100_000 },
    { date: day("2020-05-01"), value: 110_000 },
  ],
  mortgage: null,
};

vi.mock("@/lib/scoped-db", () => ({
  scopedDb: () => ({ property: { findMany: async () => [property] } }),
}));

const { getRealEstateEquityHistory } = await import("./real-estate.service");

describe("getRealEstateEquityHistory", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(day("2020-05-20"));
  });
  afterEach(() => vi.useRealTimers());

  it("counts no equity before the purchase, even with an earlier appraisal", async () => {
    const history = await getRealEstateEquityHistory("user");
    const before = history.filter((p) => p.date < "2020-03-15");
    const after = history.filter((p) => p.date >= "2020-03-15");

    expect(before.every((p) => p.close === 0)).toBe(true);
    expect(after[0].date).toBe("2020-03-15");
    // Between the appraisal and the next valuation, at the user's 50%.
    expect(after[0].close).toBeGreaterThan(50_000);
    expect(after[0].close).toBeLessThan(55_000);
    expect(history.at(-1)).toEqual({ date: "2020-05-20", close: 55_000 });
  });
});
