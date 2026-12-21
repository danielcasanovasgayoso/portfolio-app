import { describe, it, expect } from "vitest";
import {
  annualize,
  benchmarkShadowValues,
  computeAssetPerformance,
  computeMonthlyPerformance,
  computePeriodPerformance,
  moneyWeightedReturn,
  periodStartDate,
  timeWeightedReturn,
  valueOnOrBefore,
  xirr,
} from "./performance.calc";
import type { PortfolioHistoryPoint } from "./portfolio-history.calc";

function pt(date: string, close: number, flow = 0, invested = 0): PortfolioHistoryPoint {
  return { date, close, flow, invested };
}

describe("xirr", () => {
  it("returns 10% for 100 in, 110 out one year later", () => {
    const r = xirr([
      { date: "2025-01-01", amount: -100 },
      { date: "2026-01-01", amount: 110 },
    ]);
    expect(r).toBeCloseTo(0.1, 8);
  });

  it("matches a known spreadsheet XIRR with several flows", () => {
    // Spreadsheet XIRR of these flows ≈ 0.373362535.
    const r = xirr([
      { date: "2008-01-01", amount: -10000 },
      { date: "2008-03-01", amount: 2750 },
      { date: "2008-10-30", amount: 4250 },
      { date: "2009-02-15", amount: 3250 },
      { date: "2009-04-01", amount: 2750 },
    ]);
    expect(r).toBeCloseTo(0.373362535, 6);
  });

  it("handles losses", () => {
    const r = xirr([
      { date: "2025-01-01", amount: -100 },
      { date: "2026-01-01", amount: 80 },
    ]);
    expect(r).toBeCloseTo(-0.2, 8);
  });

  it("returns null when every flow has the same sign", () => {
    expect(xirr([{ date: "2025-01-01", amount: -100 }, { date: "2026-01-01", amount: -5 }])).toBeNull();
  });

  it("returns null for flows on a single day", () => {
    expect(xirr([{ date: "2025-01-01", amount: -100 }, { date: "2025-01-01", amount: 100 }])).toBeNull();
  });
});

describe("moneyWeightedReturn", () => {
  it("is cumulative (not annualized) for spans under a year", () => {
    const { rate, annualized } = moneyWeightedReturn([
      { date: "2026-01-01", amount: -100 },
      { date: "2026-02-01", amount: 102 },
    ]);
    expect(annualized).toBe(false);
    expect(rate).toBeCloseTo(0.02, 8);
  });

  it("is annualized from a year on", () => {
    const { rate, annualized } = moneyWeightedReturn([
      { date: "2024-01-01", amount: -100 },
      { date: "2026-01-01", amount: 121 },
    ]);
    expect(annualized).toBe(true);
    // 731 days (2024 is a leap year), so slightly under 10%.
    expect(rate).toBeCloseTo(Math.pow(1.21, 365 / 731) - 1, 8);
  });
});

describe("timeWeightedReturn", () => {
  it("ignores contributions: doubling money in mid-way does not change TWR", () => {
    // Day 1: 100 grows 10% → 110. Day 2: +110 deposited, all grows 10% → 242.
    const r = timeWeightedReturn([pt("d1", 100, 100), pt("d2", 110), pt("d3", 242, 110)]);
    expect(r).toBeCloseTo(1.1 * 1.1 - 1, 10);
  });

  it("chains from a starting value", () => {
    const r = timeWeightedReturn([pt("d1", 105), pt("d2", 110.25)], 100);
    expect(r).toBeCloseTo(0.1025, 10);
  });

  it("stays sane when a large buy lands on a tiny position", () => {
    // 5 € left over, then 10 000 € buy valued at a stale price (−10%).
    const r = timeWeightedReturn([pt("d1", 9005, 10000)], 5);
    expect(r).toBeCloseTo((9005 - 5 - 10000) / 10005, 10);
    expect(r!).toBeGreaterThan(-1);
  });

  it("skips days with nothing invested", () => {
    expect(timeWeightedReturn([pt("d1", 0), pt("d2", 0)])).toBeNull();
  });
});

describe("periodStartDate", () => {
  it("computes YTD, 1Y and ALL boundaries", () => {
    expect(periodStartDate("YTD", "2026-12-18")).toBe("2026-01-01");
    expect(periodStartDate("1Y", "2026-12-18")).toBe("2025-12-18");
    expect(periodStartDate("1Y", "2028-02-29")).toBe("2027-03-01");
    expect(periodStartDate("ALL", "2026-12-18")).toBeNull();
  });
});

describe("valueOnOrBefore", () => {
  const s = [
    { date: "2026-01-02", close: 1 },
    { date: "2026-01-05", close: 2 },
  ];
  it("finds the last close on or before a date", () => {
    expect(valueOnOrBefore(s, "2026-01-04")).toBe(1);
    expect(valueOnOrBefore(s, "2026-01-05")).toBe(2);
    expect(valueOnOrBefore(s, "2026-02-01")).toBe(2);
  });
  it("uses the first close when the series starts within a few days", () => {
    expect(valueOnOrBefore(s, "2025-12-31")).toBe(1);
    expect(valueOnOrBefore(s, "2025-12-26")).toBe(1);
  });
  it("has no value for a date long before the series starts", () => {
    expect(valueOnOrBefore(s, "2025-12-25")).toBeNull();
    expect(valueOnOrBefore([], "2026-01-02")).toBeNull();
  });
});

describe("computePeriodPerformance", () => {
  // 1000 invested on 2025-06-01, +500 on 2026-03-01.
  const history = [
    pt("2025-06-01", 1000, 1000),
    pt("2025-12-31", 1100),
    pt("2026-03-01", 1650, 500),
    pt("2026-12-17", 1815),
  ];

  it("measures YTD from the last value before 1 January", () => {
    const p = computePeriodPerformance(history, "YTD", "2026-12-18")!;
    expect(p.startDate).toBe("2025-12-31");
    expect(p.startValue).toBe(1100);
    expect(p.endValue).toBe(1815);
    expect(p.netFlows).toBe(500);
    expect(p.profit).toBe(215);
    expect(p.annualized).toBe(false);
    // The 500 deposit counts from the start of its day: 50 gained on
    // 1100 + 500, then 1650 → 1815 (+10%).
    expect(p.twr).toBeCloseTo((1 + 50 / 1600) * 1.1 - 1, 10);
    expect(p.mwr).not.toBeNull();
  });

  it("measures ALL from the first contribution and annualizes past a year", () => {
    const p = computePeriodPerformance(history, "ALL", "2026-12-18")!;
    expect(p.startDate).toBe("2025-06-01");
    expect(p.startValue).toBe(0);
    expect(p.netFlows).toBe(1500);
    expect(p.profit).toBe(315);
    expect(p.annualized).toBe(true);
  });

  it("returns null when no point falls inside the period", () => {
    expect(computePeriodPerformance([pt("2024-01-01", 10, 10)], "YTD", "2026-12-18")).toBeNull();
  });

  it("compares against the benchmark over the same dates", () => {
    const bench = [
      { date: "2025-12-31", close: 100 },
      { date: "2026-12-17", close: 112 },
    ];
    const p = computePeriodPerformance(history, "YTD", "2026-12-18", bench)!;
    expect(p.benchmark).toBeCloseTo(0.12, 10);
  });

  it("leaves the benchmark null when it starts long after the period", () => {
    // One year of prices cannot say what the index did since June 2025.
    const bench = [
      { date: "2025-12-31", close: 100 },
      { date: "2026-12-17", close: 112 },
    ];
    expect(computePeriodPerformance(history, "ALL", "2026-12-18", bench)!.benchmark).toBeNull();
    expect(computePeriodPerformance(history, "YTD", "2026-12-18", bench)!.benchmark).not.toBeNull();
  });

  it("leaves the benchmark null when it is unavailable", () => {
    const p = computePeriodPerformance(history, "YTD", "2026-12-18", null)!;
    expect(p.benchmark).toBeNull();
  });
});

describe("benchmarkShadowValues", () => {
  it("buys benchmark units with each flow and values them daily", () => {
    const bench = [
      { date: "2026-01-01", close: 10 },
      { date: "2026-01-02", close: 20 },
      { date: "2026-01-03", close: 25 },
    ];
    const values = benchmarkShadowValues(
      [
        { date: "2026-01-01", flow: 100 }, // 10 units
        { date: "2026-01-02", flow: 100 }, // +5 units
        { date: "2026-01-03", flow: -50 }, // −2 units
      ],
      bench
    );
    expect(values).toEqual([100, 300, 13 * 25]);
  });

  it("returns nothing when the benchmark starts long after the first flow", () => {
    const history = [
      { date: "2024-03-04", flow: 100 },
      { date: "2026-01-02", flow: 0 },
    ];
    expect(benchmarkShadowValues(history, [{ date: "2026-01-02", close: 10 }])).toEqual([]);
  });

  it("returns nothing without benchmark data", () => {
    expect(benchmarkShadowValues([{ date: "2026-01-01", flow: 1 }], [])).toEqual([]);
  });
});

describe("computeAssetPerformance", () => {
  it("counts realized gains, dividends and fees", () => {
    const p = computeAssetPerformance(
      [
        { type: "BUY", date: "2025-01-01", totalAmount: 1000 },
        { type: "SELL", date: "2025-06-01", totalAmount: 600 },
        { type: "DIVIDEND", date: "2025-09-01", totalAmount: 20 },
        { type: "FEE", date: "2025-10-01", totalAmount: 5 },
      ],
      700,
      "2026-01-01"
    )!;
    expect(p.netInvested).toBe(1000 - 600 - 20 + 5);
    expect(p.profit).toBe(700 - 385);
    expect(p.annualized).toBe(true);
    expect(p.mwr).toBeGreaterThan(0);
  });

  it("returns null without transactions", () => {
    expect(computeAssetPerformance([], 0, "2026-01-01")).toBeNull();
  });
});

describe("annualize", () => {
  it("compounds a cumulative return to a yearly rate", () => {
    expect(annualize(0.21, 730)).toBeCloseTo(0.1, 10);
  });
});

describe("computeMonthlyPerformance", () => {
  const history = [
    pt("2026-01-10", 1000, 1000),
    pt("2026-01-31", 1050),
    pt("2026-02-15", 2100, 1000), // big deposit, small gain
    pt("2026-02-28", 2079),
  ];

  it("separates market result from contributions", () => {
    const m = computeMonthlyPerformance(history);
    expect(m.map((x) => x.month)).toEqual(["2026-01", "2026-02"]);
    expect(m[0]).toMatchObject({ endValue: 1050, netFlows: 1000, profit: 50 });
    expect(m[1]).toMatchObject({ endValue: 2079, netFlows: 1000, profit: 29 });
    expect(m[0].twr).toBeCloseTo(0.05, 10);
  });

  it("keeps only the most recent months", () => {
    expect(computeMonthlyPerformance(history, 1).map((x) => x.month)).toEqual(["2026-02"]);
  });
});
