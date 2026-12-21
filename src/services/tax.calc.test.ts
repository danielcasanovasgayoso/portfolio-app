import { describe, it, expect } from "vitest";
import { extraTax, savingsTax, simulateSale, yearTax } from "./tax.calc";

describe("savingsTax", () => {
  it("applies each bracket to its own slice", () => {
    expect(savingsTax(1_000, 2026)).toBeCloseTo(190, 8);
    expect(savingsTax(6_000, 2026)).toBeCloseTo(1_140, 8);
    expect(savingsTax(10_000, 2026)).toBeCloseTo(1_140 + 840, 8);
    expect(savingsTax(400_000, 2026)).toBeCloseTo(1_140 + 9_240 + 34_500 + 27_000 + 30_000, 6);
  });

  it("uses the scale of the year", () => {
    expect(savingsTax(400_000, 2024)).toBeCloseTo(1_140 + 9_240 + 34_500 + 27_000 + 28_000, 6);
    expect(savingsTax(300_000, 2022)).toBeCloseTo(1_140 + 9_240 + 34_500 + 26_000, 6);
    expect(savingsTax(300_000, 2019)).toBeCloseTo(1_140 + 9_240 + 57_500, 6);
  });

  it("is zero for an empty or negative base", () => {
    expect(savingsTax(0, 2026)).toBe(0);
    expect(savingsTax(-500, 2026)).toBe(0);
  });
});

describe("year tax", () => {
  it("taxes dividends even in a year of net losses", () => {
    expect(yearTax({ year: 2026, netGains: -1000, dividends: 100 })).toBeCloseTo(19, 8);
  });

  it("prices an extra gain at the marginal rate", () => {
    const base = { year: 2026, netGains: 5_500, dividends: 0 };
    // 500 left at 19%, then 500 at 21%.
    expect(extraTax(base, 1_000)).toBeCloseTo(95 + 105, 8);
  });

  it("gives back tax when a loss offsets gains already realized", () => {
    const base = { year: 2026, netGains: 1_000, dividends: 0 };
    expect(extraTax(base, -400)).toBeCloseTo(-76, 8);
    expect(extraTax(base, -5_000)).toBeCloseTo(-190, 8);
  });
});

describe("simulateSale", () => {
  const lots = [
    { shares: 10, unitCost: 50, acquiredOn: "2024-01-01" },
    { shares: 10, unitCost: 90, acquiredOn: "2025-01-01" },
  ];
  const base = { year: 2026, netGains: 0, dividends: 0 };

  it("sells the oldest lots first", () => {
    const s = simulateSale(lots, 100, 1_000, base);
    expect(s).toMatchObject({ shares: 10, proceeds: 1000, cost: 500, gain: 500 });
    expect(s.tax).toBeCloseTo(95, 8);
    expect(s.net).toBeCloseTo(905, 8);
  });

  it("caps the sale at the whole position", () => {
    const s = simulateSale(lots, 100, 1_000_000, base);
    expect(s.shares).toBe(20);
    expect(s.gain).toBe(600);
  });

  it("returns zeros without an amount or a price", () => {
    expect(simulateSale(lots, 100, 0, base)).toMatchObject({ shares: 0, gain: 0, tax: 0, net: 0 });
    expect(simulateSale(lots, 0, 100, base)).toMatchObject({ shares: 0, proceeds: 0 });
    expect(simulateSale(lots, 100, -5, base).shares).toBe(0);
  });
});
