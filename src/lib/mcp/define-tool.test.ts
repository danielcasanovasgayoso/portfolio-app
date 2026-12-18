import { describe, it, expect } from "vitest";
import { decimalString, localDay, sampleSeries } from "./define-tool";

describe("sampleSeries", () => {
  const points = [
    { date: "2026-01-30", close: 1 },
    { date: "2026-01-31", close: 2 },
    { date: "2026-02-02", close: 3 }, // Monday
    { date: "2026-02-08", close: 4 }, // Sunday, same week
    { date: "2026-02-09", close: 5 }, // next Monday
    { date: "2026-03-01", close: 6 },
  ];

  it("returns every point for daily", () => {
    expect(sampleSeries(points, "daily")).toEqual(points);
  });

  it("keeps the last point of each month", () => {
    expect(sampleSeries(points, "monthly").map((p) => p.date)).toEqual([
      "2026-01-31",
      "2026-02-09",
      "2026-03-01",
    ]);
  });

  it("keeps the last point of each Monday-based week", () => {
    expect(sampleSeries(points, "weekly").map((p) => p.date)).toEqual([
      "2026-01-31",
      "2026-02-08",
      "2026-02-09",
      "2026-03-01",
    ]);
  });

  it("handles an empty series", () => {
    expect(sampleSeries([], "monthly")).toEqual([]);
  });
});

describe("decimalString", () => {
  it.each([
    [1000, 4, "1000"],
    [12.5, 4, "12.5"],
    [0.1 + 0.2, 4, "0.3"],
    [1e-7, 8, "0.0000001"],
    [0, 4, "0"],
  ])("%s (max %s decimals) → %s", (n, decimals, expected) => {
    expect(decimalString(n, decimals)).toBe(expected);
  });
});

describe("localDay", () => {
  it("builds local midnight of the given calendar day", () => {
    const d = localDay("2026-03-05");
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 2, 5, 0]);
  });
});
