import { describe, it, expect } from "vitest";
import { priceFromTotal, totalFromPrice } from "./transaction-amount";

describe("transaction amounts", () => {
  it("adds fees to a purchase and takes them from a sale", () => {
    expect(totalFromPrice("BUY", 10, 5, 1)).toBe(51);
    expect(totalFromPrice("TRANSFER_IN", 10, 5)).toBe(50);
    expect(totalFromPrice("SELL", 10, 5, 1)).toBe(49);
  });

  it("recovers the price from the total", () => {
    expect(priceFromTotal("BUY", 10, 51, 1)).toBe(5);
    expect(priceFromTotal("SELL", 10, 49, 1)).toBe(5);
  });
});
