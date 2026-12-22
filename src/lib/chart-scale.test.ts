import { describe, it, expect } from "vitest";
import {
  formatAxisDate,
  formatAxisValue,
  niceScale,
  timeTicks,
  toTime,
  windowSeries,
} from "./chart-scale";

const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

describe("niceScale", () => {
  it("rounds the range out to clean ticks that contain the data", () => {
    const s = niceScale(110_864, 141_047);
    expect(s.ticks).toEqual([110_000, 120_000, 130_000, 140_000, 150_000]);
    expect(s.domain).toEqual([110_000, 150_000]);
  });
  it("handles small prices without floating point noise", () => {
    expect(niceScale(0.12, 0.31).ticks).toEqual([0.1, 0.15, 0.2, 0.25, 0.3, 0.35]);
  });
  it("opens a range around a flat series", () => {
    const { domain } = niceScale(1000, 1000);
    expect(domain[0]).toBeLessThan(1000);
    expect(domain[1]).toBeGreaterThan(1000);
    expect(niceScale(0, 0).ticks.length).toBeGreaterThan(1);
  });
  it("never goes below zero for positive data", () => {
    expect(niceScale(5, 100).domain[0]).toBe(0);
  });
});

describe("formatAxisValue", () => {
  it("is compact from 10.000 up, with the decimals the step needs", () => {
    expect(formatAxisValue(140_000, niceScale(110_864, 141_047), "en-GB")).toBe("140k");
    expect(formatAxisValue(22_000, niceScale(19_650, 24_550), "en-GB")).toBe("22k");
    expect(formatAxisValue(21_500, niceScale(20_600, 22_400), "en-GB")).toBe("21.5k");
  });
  it("keeps aligned decimals below that", () => {
    const s = niceScale(43.4, 50.4);
    expect(formatAxisValue(44, s, "es-ES")).toBe("44");
    expect(formatAxisValue(0.2, niceScale(0.12, 0.31), "es-ES")).toBe("0,20");
  });
});

describe("timeTicks", () => {
  const ticks = (a: string, b: string) => timeTicks(toTime(a), toTime(b)).map(iso);

  it("uses month starts on long ranges", () => {
    expect(ticks("2026-01-01", "2026-12-22")).toEqual([
      "2026-01-01",
      "2026-04-01",
      "2026-07-01",
      "2026-10-01",
    ]);
  });
  it("uses days on short ranges, ending on the last one", () => {
    expect(ticks("2026-12-15", "2026-12-22")).toEqual([
      "2026-12-16",
      "2026-12-18",
      "2026-12-20",
      "2026-12-22",
    ]);
  });
  it("never returns more than the maximum", () => {
    for (const end of ["2026-02-01", "2026-03-20", "2027-06-01", "2031-01-01", "2056-01-01"]) {
      const t = ticks("2026-01-01", end);
      expect(t.length).toBeGreaterThan(0);
      expect(t.length).toBeLessThanOrEqual(5);
    }
  });
});

describe("formatAxisDate", () => {
  it("adds only the detail the range needs", () => {
    const at = toTime("2026-04-01");
    const range = (a: string, b: string): [number, number] => [toTime(a), toTime(b)];
    expect(formatAxisDate(at, range("2026-03-20", "2026-04-10"), "es-ES")).toBe("1 abr");
    expect(formatAxisDate(at, range("2026-01-01", "2026-12-31"), "es-ES")).toBe("abr");
    expect(formatAxisDate(at, range("2024-01-01", "2026-12-31"), "es-ES")).toBe("abr 26");
  });
});

describe("windowSeries", () => {
  const data = [
    { date: "2025-12-20", close: 21_100 },
    { date: "2026-03-02", close: 19_650 },
    { date: "2026-12-01", close: 24_550 },
  ];
  const today = "2026-12-22";

  it("filters a daily series by date", () => {
    expect(windowSeries(data, "2026-01-01", { today })).toEqual(data.slice(1));
    expect(windowSeries(data, null, { today })).toEqual(data);
  });
  it("opens a step series with the value it already had and runs to today", () => {
    expect(windowSeries(data, "2026-01-01", { step: true, today })).toEqual([
      { date: "2026-01-01", close: 21_100 },
      data[1],
      data[2],
      { date: today, close: 24_550 },
    ]);
  });
  it("draws a flat line when a step series did not change in the window", () => {
    expect(windowSeries(data, "2026-12-15", { step: true, today })).toEqual([
      { date: "2026-12-15", close: 24_550 },
      { date: today, close: 24_550 },
    ]);
  });
  it("does not invent a value before the first point", () => {
    expect(windowSeries(data, "2025-01-01", { step: true, today })[0]).toEqual(data[0]);
  });
});
