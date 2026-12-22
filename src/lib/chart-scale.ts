// Axis and time-window maths shared by the charts. Pure, so it is unit tested.

const DAY_MS = 86_400_000;

/** Chart x value of a date-only string (YYYY-MM-DD): its UTC midnight. */
export function toTime(date: string): number {
  return Date.parse(`${date.slice(0, 10)}T00:00:00Z`);
}

/** Smallest of 1, 2, 2.5 or 5 × 10ⁿ that is at least `raw`. */
function niceStep(raw: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const factor = [1, 2, 2.5, 5, 10].find((f) => f * magnitude >= raw * 0.999) ?? 10;
  return factor * magnitude;
}

export interface AxisScale {
  domain: [number, number];
  ticks: number[];
  step: number;
}

/** Rounds a value range out to clean ticks (e.g. 107.602–144.901 → 100k…150k). */
export function niceScale(min: number, max: number, intervals = 4): AxisScale {
  if (!(max > min)) {
    // Flat series: open the range around the value so the line sits mid-chart.
    const pad = Math.abs(max) * 0.05 || 1;
    max += pad;
    min -= pad;
  }
  const step = niceStep((max - min) / intervals);
  const first = Math.floor(min / step + 1e-9);
  const last = Math.ceil(max / step - 1e-9);
  const ticks: number[] = [];
  for (let i = first; i <= last; i++) ticks.push(Number((i * step).toPrecision(12)));
  return { domain: [ticks[0], ticks[ticks.length - 1]], ticks, step };
}

/** Compact from 10.000 up ("140 mil"), with only the decimals the step needs. */
export function formatAxisValue(value: number, scale: AxisScale, intlLocale: string): string {
  const largest = Math.max(...scale.ticks.map(Math.abs));
  const compact = largest >= 10_000;
  const unit = !compact ? 1 : largest >= 1_000_000 ? 1_000_000 : 1_000;
  let digits = 0;
  while (digits < 4) {
    const scaled = (scale.step / unit) * 10 ** digits;
    if (Math.abs(scaled - Math.round(scaled)) < 1e-6) break;
    digits++;
  }
  return new Intl.NumberFormat(intlLocale, {
    notation: compact ? "compact" : "standard",
    minimumFractionDigits: compact ? 0 : digits,
    maximumFractionDigits: digits,
  }).format(value);
}

/** Up to `max` ticks on whole days (short ranges) or on the first of a month. */
export function timeTicks(from: number, to: number, max = 5): number[] {
  const days = (to - from) / DAY_MS;
  if (days < 1) return [from];

  if (days <= 62) {
    const step = [1, 2, 7, 14, 21].find((s) => days / s < max) ?? 21;
    const ticks: number[] = [];
    for (let t = to; t >= from; t -= step * DAY_MS) ticks.unshift(t);
    return ticks;
  }

  const start = new Date(from);
  const firstMonth =
    start.getUTCFullYear() * 12 + start.getUTCMonth() + (start.getUTCDate() > 1 ? 1 : 0);
  const end = new Date(to);
  const lastMonth = end.getUTCFullYear() * 12 + end.getUTCMonth();

  for (const step of [1, 2, 3, 4, 6, 12, 24, 60, 120]) {
    const ticks: number[] = [];
    for (let m = Math.ceil(firstMonth / step) * step; m <= lastMonth; m += step) {
      ticks.push(Date.UTC(Math.floor(m / 12), m % 12, 1));
    }
    if (ticks.length <= max) return ticks;
  }
  return [from, to];
}

/** "5 dic" on short ranges, "abr" within a year, "abr 25" beyond. */
export function formatAxisDate(
  time: number,
  range: [number, number],
  intlLocale: string
): string {
  const days = (range[1] - range[0]) / DAY_MS;
  const options: Intl.DateTimeFormatOptions =
    days <= 62
      ? { day: "numeric", month: "short" }
      : days <= 370
        ? { month: "short" }
        : { month: "short", year: "2-digit" };
  return new Intl.DateTimeFormat(intlLocale, { ...options, timeZone: "UTC" }).format(time);
}

/**
 * Points of `data` (oldest first) on or after `cutoff`; null means all.
 *
 * A `step` series only has a point when it changes, such as a cash balance.
 * It still has a value in between, so the window opens with the value it had
 * at the cutoff and runs until `today`.
 */
export function windowSeries<T extends { date: string }>(
  data: T[],
  cutoff: string | null,
  options: { step?: boolean; today: string }
): T[] {
  const inside = cutoff === null ? data : data.filter((d) => d.date >= cutoff);
  if (!options.step) return inside;

  const result = [...inside];
  const before = data[data.length - inside.length - 1];
  if (cutoff !== null && before && inside[0]?.date !== cutoff) {
    result.unshift({ ...before, date: cutoff });
  }
  const last = result[result.length - 1];
  if (last && last.date < options.today) result.push({ ...last, date: options.today });
  return result;
}
