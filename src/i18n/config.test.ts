import { describe, it, expect } from "vitest";
import { isLocale } from "./config";

describe("isLocale", () => {
  it("accepts supported locales", () => {
    expect(isLocale("en")).toBe(true);
    expect(isLocale("es")).toBe(true);
  });

  it.each(["", "fr", "EN", "../en", "en.json", null, undefined, 1])("rejects %j", (value) => {
    expect(isLocale(value)).toBe(false);
  });
});
