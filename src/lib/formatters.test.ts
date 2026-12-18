import { describe, it, expect } from "vitest";
import { getFormattersFor, toIntlLocale } from "./formatters";

describe("toIntlLocale", () => {
  it("maps app locales to Intl locales", () => {
    expect(toIntlLocale("en")).toBe("en-GB");
    expect(toIntlLocale("es")).toBe("es-ES");
    expect(toIntlLocale("es-ES")).toBe("es-ES");
  });
  it("falls back to Spanish for unknown or missing locales", () => {
    expect(toIntlLocale(undefined)).toBe("es-ES");
    expect(toIntlLocale("fr")).toBe("es-ES");
  });
});

describe("getFormattersFor", () => {
  const es = getFormattersFor("es");
  const en = getFormattersFor("en");

  it("formats currency per locale with plain spaces", () => {
    expect(es.formatCurrency(12345.5)).toBe("12.345,50 €");
    expect(en.formatCurrency(12345.5)).toBe("€12,345.50");
    expect(es.formatCurrency(null)).toBe("—");
  });

  it("formats signed percentages from ratios", () => {
    expect(es.formatPercent(0.1234)).toBe("+12,34 %");
    expect(en.formatPercent(0.1234)).toBe("+12.34%");
    expect(en.formatPercent(-0.0123)).toBe("-1.23%");
    expect(en.formatPercent(0)).toBe("0.00%");
    expect(en.formatPercent(undefined)).toBe("—");
  });

  it("formats numbers and shares", () => {
    expect(es.formatNumber(1234.5)).toBe("1234,50");
    expect(en.formatShares(1.5)).toBe("1.5000");
  });

  it("formats date-only values in UTC", () => {
    expect(es.formatDate("2026-03-05")).toBe("05 mar 2026");
    expect(en.formatDate("2026-03-05")).toBe("05 Mar 2026");
    expect(en.formatDate("not a date")).toBe("not a date");
    expect(en.formatDate(null)).toBe("—");
  });

  it("reuses instances per locale", () => {
    expect(getFormattersFor("es")).toBe(es);
  });
});
