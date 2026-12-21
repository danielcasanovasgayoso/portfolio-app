// Spanish savings tax (IRPF, base del ahorro) and sale simulation. Pure, and
// safe to import from client code.
//
// These are estimates: they leave out losses carried from earlier years, the
// limited offset between losses and dividends, the repurchase rule and the
// regional regimes of the Basque Country and Navarre.

import { costOf, takeFifo, type TaxLot } from "./tax-lots.calc";

/** Marginal rate from `from` euros up to the next bracket. */
interface Bracket {
  from: number;
  rate: number;
}

/** Savings scale per first year it applies to, newest first. */
const SAVINGS_SCALES: { since: number; brackets: Bracket[] }[] = [
  {
    since: 2025,
    brackets: [
      { from: 0, rate: 0.19 },
      { from: 6_000, rate: 0.21 },
      { from: 50_000, rate: 0.23 },
      { from: 200_000, rate: 0.27 },
      { from: 300_000, rate: 0.3 },
    ],
  },
  {
    since: 2023,
    brackets: [
      { from: 0, rate: 0.19 },
      { from: 6_000, rate: 0.21 },
      { from: 50_000, rate: 0.23 },
      { from: 200_000, rate: 0.27 },
      { from: 300_000, rate: 0.28 },
    ],
  },
  {
    since: 2021,
    brackets: [
      { from: 0, rate: 0.19 },
      { from: 6_000, rate: 0.21 },
      { from: 50_000, rate: 0.23 },
      { from: 200_000, rate: 0.26 },
    ],
  },
  {
    since: 0,
    brackets: [
      { from: 0, rate: 0.19 },
      { from: 6_000, rate: 0.21 },
      { from: 50_000, rate: 0.23 },
    ],
  },
];

/** Tax on a savings base in a given year. Zero for an empty or negative base. */
export function savingsTax(base: number, year: number): number {
  const { brackets } = SAVINGS_SCALES.find((s) => year >= s.since)!;
  return brackets.reduce((tax, { from, rate }, i) => {
    const upTo = brackets[i + 1]?.from ?? Infinity;
    return tax + Math.max(0, Math.min(base, upTo) - from) * rate;
  }, 0);
}

/** What a year has already added to the savings base. */
export interface SavingsBase {
  year: number;
  /** Gains minus losses realized by sales. */
  netGains: number;
  dividends: number;
}

/** Estimated tax of a year. A net loss does not reduce the dividends' tax. */
export function yearTax({ year, netGains, dividends }: SavingsBase): number {
  return savingsTax(Math.max(0, netGains) + dividends, year);
}

/** How much the year's tax changes when `gain` is realized on top of it. */
export function extraTax(base: SavingsBase, gain: number): number {
  return yearTax({ ...base, netGains: base.netGains + gain }) - yearTax(base);
}

export interface SaleSimulation {
  shares: number;
  proceeds: number;
  cost: number;
  gain: number;
  /** Change in the year's tax; negative when a loss offsets earlier gains. */
  tax: number;
  /** Proceeds minus tax. */
  net: number;
}

/**
 * Tax outcome of selling `amount` euros of an asset at `price` today, taking
 * the oldest lots first. The amount is capped at the whole position.
 */
export function simulateSale(
  lots: TaxLot[],
  price: number,
  amount: number,
  base: SavingsBase
): SaleSimulation {
  const held = lots.reduce((sum, l) => sum + l.shares, 0);
  const shares = price > 0 ? Math.min(Math.max(amount, 0) / price, held) : 0;
  const { taken } = takeFifo(lots, shares);
  const proceeds = shares * price;
  const cost = costOf(taken);
  const gain = proceeds - cost;
  const tax = extraTax(base, gain);
  return { shares, proceeds, cost, gain, tax, net: proceeds - tax };
}
