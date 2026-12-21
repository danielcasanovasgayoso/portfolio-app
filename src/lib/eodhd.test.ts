import { describe, it, expect, vi, afterEach } from "vitest";
import { fetchBatchRealTimePrices, fetchRealTimePrice, normalizeQuote } from "./eodhd";

const liveQuote = {
  code: "ETF.XETRA",
  timestamp: 1766300000,
  gmtoffset: 0,
  open: 52,
  high: 54,
  low: 51,
  close: 53,
  volume: 100,
  previousClose: 53.5,
  change: -0.5,
  change_p: -0.93,
};

/** What EODHD answers for a symbol without live data. */
const emptyQuote = {
  code: "PLAN.F",
  timestamp: "NA",
  gmtoffset: 0,
  open: "NA",
  high: "NA",
  low: "NA",
  close: "NA",
  volume: "NA",
  previousClose: "NA",
  change: "NA",
  change_p: "NA",
};

function respondWith(body: unknown) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body))));
}

afterEach(() => vi.unstubAllGlobals());

describe("normalizeQuote", () => {
  it("keeps a live quote", () => {
    expect(normalizeQuote(liveQuote)).toEqual(liveQuote);
  });

  it("rejects quotes without a usable close", () => {
    expect(normalizeQuote(emptyQuote)).toBeNull();
    expect(normalizeQuote({ ...liveQuote, close: 0 })).toBeNull();
    expect(normalizeQuote({ ...liveQuote, close: null })).toBeNull();
    expect(normalizeQuote(null)).toBeNull();
  });

  it("fills the other fields when only the close is known", () => {
    expect(normalizeQuote({ ...emptyQuote, close: "12.345" })).toMatchObject({
      open: 12.345,
      high: 12.345,
      low: 12.345,
      close: 12.345,
      volume: 0,
    });
  });
});

describe("real-time prices", () => {
  it("leaves symbols without a live price out of a batch", async () => {
    respondWith([liveQuote, emptyQuote]);
    const prices = await fetchBatchRealTimePrices(["ETF.XETRA", "PLAN.F"], { apiKey: "k" });
    expect([...prices.keys()]).toEqual(["ETF.XETRA"]);
  });

  it("returns null for a single symbol without a live price", async () => {
    respondWith(emptyQuote);
    expect(await fetchRealTimePrice("PLAN.F", { apiKey: "k" })).toBeNull();
  });
});
