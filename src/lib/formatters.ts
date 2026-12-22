// Locale-aware currency, number, percent and date formatters.
//
// Components don't build these directly: client components and synchronous
// server components call `useFormatters()` (src/lib/use-formatters.ts), async
// server components call `await getFormatters()` (src/lib/formatters.server.ts).
// Both resolve the UI language chosen in Settings, so "1.234,50 €" in Spanish
// becomes "€1,234.50" in English.

const INTL_LOCALES: Record<string, string> = {
  en: "en-GB",
  es: "es-ES",
};
const FALLBACK_INTL_LOCALE = "es-ES";

/** Maps an app locale ("en" | "es") to the BCP 47 locale used by Intl. */
export function toIntlLocale(locale: string | null | undefined): string {
  if (!locale) return FALLBACK_INTL_LOCALE;
  return INTL_LOCALES[locale] ?? INTL_LOCALES[locale.split("-")[0]] ?? FALLBACK_INTL_LOCALE;
}

/**
 * Collapses the non-breaking / narrow-no-break spaces that ICU emits (e.g.
 * between the amount and the € sign) to a regular space. Node and the browser
 * can disagree on which space they use, which causes React hydration mismatches;
 * normalizing here makes the output deterministic across both.
 */
function normalizeSpaces(s: string): string {
  return s.replace(/[\u00a0\u202f]/g, " ");
}

export interface Formatters {
  /** BCP 47 locale for ad-hoc Intl / toLocale*String calls (e.g. chart axes). */
  intlLocale: string;
  formatCurrency(value: number | null | undefined): string;
  /** Signed percentage from a ratio: 0.1234 → "+12.34%". */
  formatPercent(value: number | null | undefined): string;
  /** Unsigned share of a total from a ratio: 0.545 → "54.5%". */
  formatWeight(value: number | null | undefined): string;
  formatNumber(value: number | null | undefined): string;
  formatShares(value: number | null | undefined): string;
  /** Date-only value (YYYY-MM-DD or ISO) → "05 Mar 2026". */
  formatDate(value: string | null | undefined): string;
}

function buildFormatters(intlLocale: string): Formatters {
  const currency = new Intl.NumberFormat(intlLocale, {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    // Spanish leaves four-digit amounts ungrouped by default ("1500,00 €"),
    // which reads as a different scale next to "24.550,00 €" in a list.
    useGrouping: "always",
  });
  const percent = new Intl.NumberFormat(intlLocale, {
    style: "percent",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    signDisplay: "exceptZero",
  });
  const weight = new Intl.NumberFormat(intlLocale, {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const number = new Intl.NumberFormat(intlLocale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const shares = new Intl.NumberFormat(intlLocale, {
    minimumFractionDigits: 4,
    maximumFractionDigits: 4,
  });
  // Date-only values (YYYY-MM-DD) are anchored to UTC midnight, so format in
  // UTC to avoid a timezone-dependent day shift between server and client.
  const date = new Intl.DateTimeFormat(intlLocale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

  return {
    intlLocale,
    formatCurrency: (value) =>
      value == null ? "—" : normalizeSpaces(currency.format(value)),
    formatPercent: (value) =>
      value == null ? "—" : normalizeSpaces(percent.format(value)),
    formatWeight: (value) =>
      value == null ? "—" : normalizeSpaces(weight.format(value)),
    formatNumber: (value) =>
      value == null ? "—" : normalizeSpaces(number.format(value)),
    formatShares: (value) =>
      value == null ? "—" : normalizeSpaces(shares.format(value)),
    formatDate: (value) => {
      if (!value) return "—";
      const d = new Date(value);
      return isNaN(d.getTime()) ? value : date.format(d);
    },
  };
}

const cache = new Map<string, Formatters>();

/** Formatters for an app locale ("en" | "es"); instances are reused. */
export function getFormattersFor(locale: string | null | undefined): Formatters {
  const intlLocale = toIntlLocale(locale);
  let f = cache.get(intlLocale);
  if (!f) {
    f = buildFormatters(intlLocale);
    cache.set(intlLocale, f);
  }
  return f;
}

/** Text color for a gain or loss, judged on the two decimals that are shown. */
export function gainTextClass(value: number | null | undefined): string {
  const cents = Math.round((value ?? 0) * 100);
  if (cents === 0) return "";
  return cents > 0 ? "text-gain" : "text-loss";
}
