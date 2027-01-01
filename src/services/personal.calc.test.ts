import { describe, it, expect } from "vitest";
import { assetHistory, loanSchedule, personalSnapshot, personalSummary } from "./personal.calc";
import { PersonalItemSchema, type PersonalAsset, type PersonalLoan } from "@/lib/personal";

const asset: PersonalAsset = {
  type: "car",
  price: 35000,
  purchase: "2020-01-31",
  registered: "2020-01-31",
  method: "tiered",
  rates: [0.2, 0.15, 0.1],
  annualLoss: 5000,
  floor: 2000,
  valuations: [],
};
const loan: PersonalLoan = {
  principal: 12000,
  rate: 0,
  months: 12,
  start: "2020-01-31",
  first: "2020-02-29",
  balloon: 0,
  fee: 200,
  events: [],
};
describe("personal valuations", () => {
  it("applies compounding tiers, repeating the last one", () => {
    const points = assetHistory(asset, "2024-01-31");
    expect(points.filter((_, i) => i % 12 === 0).map((x) => x.close)).toEqual([
      35000, 28000, 23800, 21420, 19278,
    ]);
  });
  it("honours age at purchase and re-anchors only from appraisal dates", () => {
    const car = {
      ...asset,
      registered: "2019-01-31",
      valuations: [{ date: "2021-01-31", value: 25000 }],
    };
    const original = assetHistory({ ...car, valuations: [] }, "2021-01-30");
    const points = assetHistory(car, "2022-01-31");
    expect(points.slice(0, 12)).toEqual(original.slice(0, 12));
    expect(points[12].close).toBe(25000);
    expect(points.at(-1)?.close).toBe(22500);
    expect(assetHistory(car, "2019-12-01")).toEqual([]);
  });
  it("supports manual, constant percentage and linear depreciation with a floor", () => {
    const last = (method: PersonalAsset["method"]) =>
      assetHistory({ ...asset, method }, "2027-01-31").at(-1)?.close;
    expect(last("manual")).toBe(35000);
    expect(last("linear")).toBe(2000);
    expect(last("percentage")).toBe(7340.03);
  });
});
describe("fixed loans", () => {
  it("clamps end of month and settles even when rounding leaves cents", () => {
    const rows = loanSchedule({ ...loan, first: "2021-01-31", months: 3, principal: 100 });
    expect(rows.map((x) => x.date)).toEqual(["2021-01-31", "2021-02-28", "2021-03-31"]);
    expect(rows.map((x) => x.payment)).toEqual([33.33, 33.33, 33.34]);
    expect(rows.at(-1)?.balance).toBe(0);
  });
  it("charges interest on the balloon, keeping it until the final payment", () => {
    const rows = loanSchedule({ ...loan, rate: 0.12, balloon: 6000 });
    expect(rows[0]).toMatchObject({ payment: 593.09, interest: 120, balance: 11526.91 });
    expect(rows.at(-1)?.payment).toBeCloseTo(6593.09, 0);
    expect(rows.at(-1)?.balance).toBe(0);
  });
  it("honours actual repayment dates, including before the first payment", () => {
    const early = {
      ...loan,
      events: [{ date: "2020-02-10", amount: 6000, mode: "reduce" as const }],
    };
    const item = { asset: null, name: "loan", loan: early };
    expect(personalSnapshot(item, "2020-02-09").net).toBe(-12000);
    expect(personalSnapshot(item, "2020-02-10").net).toBe(-6000);
    expect(personalSnapshot(item, "2020-02-29").net).toBe(-5500);
    expect(
      loanSchedule({ ...loan, events: [{ date: "2020-02-10", amount: 6000, mode: "shorten" }] }),
    ).toHaveLength(7);
  });
  it("brings a balloon forward when reducing the term", () => {
    const rows = loanSchedule({
      ...loan,
      balloon: 6000,
      events: [{ date: "2020-02-10", amount: 3000, mode: "shorten" }],
    });
    expect(rows.filter((x) => x.kind === "payment")).toHaveLength(6);
    expect(rows.at(-1)).toMatchObject({ payment: 6500, balance: 0 });
  });
  it("applies a same-day statement correction after the regular installment", () => {
    const item = {
      name: "loan",
      asset: null,
      loan: { ...loan, events: [{ date: loan.first, amount: 5500, mode: "balance" as const }] },
    };
    const result = personalSnapshot(item, "2020-03-29");
    expect(result.history).toEqual([
      { date: loan.start, close: -12000 },
      { date: loan.first, close: -5500 },
      { date: "2020-03-29", close: -5000 },
    ]);
  });
});
describe("personal net worth", () => {
  it("subtracts each debt once, including negative equity, only through today", () => {
    const today = "2020-02-29";
    const result = personalSummary(
      [
        { name: "Car", asset, loan: { ...loan, principal: 48000 } },
        { name: "Cash loan", asset: null, loan },
      ],
      today,
    );
    expect(result.summary).toMatchObject({ debt: 55000, net: result.summary.value - 55000 });
    expect(result.history.at(-1)).toEqual({ date: today, close: result.summary.net });
    expect(result.history[0].close).toEqual(-25000);
  });
  it("rejects orphan records, impossible rates, invalid dates and duplicate appraisals", () => {
    const v = { value: 15000, date: "2020-02-01" };
    for (const row of [
      { asset: null, loan: null },
      { asset, loan: { ...loan, balloon: 15000 } },
      { asset, loan: { ...loan, rate: 5 } },
      { asset: { ...asset, valuations: [v, v] }, loan },
      { asset: { ...asset, purchase: "2020-02-30" }, loan },
    ]) {
      expect(PersonalItemSchema.safeParse({ name: "x", ...row }).success).toBe(false);
    }
  });
});
