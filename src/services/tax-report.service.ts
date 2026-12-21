// Tax report of the investments domain: gains realized per year, the gain and
// tax latent in the open positions, and the lots the sale simulator needs.
//
// Pension plans are left out: withdrawals are taxed as employment income, not
// as capital gains.

import { scopedDb } from "@/lib/scoped-db";
import { toLotTransaction } from "./holdings.service";
import { getPortfolioData } from "./portfolio.service";
import { computeTaxLots, costOf, TRANSFER_WINDOW_DAYS, type TaxLot } from "./tax-lots.calc";
import { extraTax, yearTax, type SavingsBase } from "./tax.calc";

export interface TaxSale {
  transactionId: string;
  date: string;
  assetName: string;
  proceeds: number;
  cost: number;
  gain: number;
  /** More shares were sold than the recorded purchases cover. */
  incomplete: boolean;
}

export interface TaxYear extends SavingsBase {
  tax: number;
  /** Newest first. */
  sales: TaxSale[];
}

export interface TaxPosition {
  assetId: string;
  name: string;
  /** Null when the asset has no market price. */
  price: number | null;
  marketValue: number;
  cost: number;
  gain: number;
  lots: TaxLot[];
}

export interface TransferWarning {
  transactionId: string;
  date: string;
  assetName: string;
  direction: "IN" | "OUT";
  amount: number;
}

export interface TaxReport {
  /** The running year, always present even without sales. */
  current: TaxYear;
  /** Earlier years with sales or dividends, newest first. */
  previous: TaxYear[];
  /** Largest gain first. */
  positions: TaxPosition[];
  latentGain: number;
  /** Extra tax this year if every position were sold today. */
  latentTax: number;
  warnings: TransferWarning[];
}

export async function getTaxReport(userId: string, today = new Date()): Promise<TaxReport> {
  const [transactions, portfolio] = await Promise.all([
    scopedDb(userId).transaction.findMany({
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
      include: { asset: { select: { name: true, category: true } } },
    }),
    getPortfolioData(userId),
  ]);

  const assets = new Map(transactions.map((t) => [t.assetId, t.asset]));
  const nameOf = (assetId: string) => assets.get(assetId)?.name ?? "";
  const isPension = (assetId: string) => assets.get(assetId)?.category === "PENSION";

  const { lots, disposals, unmatchedTransfers } = computeTaxLots(
    transactions.map(toLotTransaction)
  );

  const currentYear = today.getUTCFullYear();
  const years = new Map<number, TaxYear>();
  const yearOf = (date: string): TaxYear => {
    const year = Number(date.slice(0, 4));
    let entry = years.get(year);
    if (!entry) {
      entry = { year, netGains: 0, dividends: 0, tax: 0, sales: [] };
      years.set(year, entry);
    }
    return entry;
  };
  yearOf(`${currentYear}-01-01`);

  for (const d of disposals) {
    if (isPension(d.assetId)) continue;
    const entry = yearOf(d.date);
    entry.netGains += d.gain;
    entry.sales.unshift({
      transactionId: d.transactionId,
      date: d.date,
      assetName: nameOf(d.assetId),
      proceeds: d.proceeds,
      cost: d.cost,
      gain: d.gain,
      incomplete: d.uncoveredShares > 0,
    });
  }
  for (const t of transactions) {
    if (t.type !== "DIVIDEND" || isPension(t.assetId)) continue;
    yearOf(t.date.toISOString()).dividends += Number(t.totalAmount);
  }
  for (const entry of years.values()) entry.tax = yearTax(entry);

  const { funds, etfs, stocks } = portfolio.holdings;
  const positions = [...funds, ...etfs, ...stocks]
    .map((h): TaxPosition => {
      const open = lots.get(h.assetId!) ?? [];
      const cost = costOf(open);
      return {
        assetId: h.assetId!,
        name: h.name,
        price: h.manualPricing ? null : h.currentPrice,
        marketValue: h.marketValue,
        cost,
        gain: h.marketValue - cost,
        lots: open,
      };
    })
    .sort((a, b) => b.gain - a.gain);

  const current = years.get(currentYear)!;
  const latentGain = positions.reduce((sum, p) => sum + p.gain, 0);

  // A transfer that left a few days ago is still settling, not missing.
  const settledBefore = new Date(today);
  settledBefore.setUTCDate(settledBefore.getUTCDate() - TRANSFER_WINDOW_DAYS);
  const settledDay = settledBefore.toISOString().slice(0, 10);

  return {
    current,
    previous: [...years.values()]
      .filter((y) => y.year !== currentYear)
      .sort((a, b) => b.year - a.year),
    positions,
    latentGain,
    latentTax: extraTax(current, latentGain),
    warnings: unmatchedTransfers
      .filter((u) => u.direction === "IN" || u.date < settledDay)
      .map((u) => ({
        transactionId: u.transactionId,
        date: u.date,
        assetName: nameOf(u.assetId),
        direction: u.direction,
        amount: u.amount,
      })),
  };
}
