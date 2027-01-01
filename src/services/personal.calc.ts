import type { PersonalAsset, PersonalLoan, PersonalItem } from "@/lib/personal";
import { mergeSeries, type SeriesPoint } from "@/lib/series";
import { monthlyPayment } from "./amortization";

const cents = (v: number) => Math.round(v * 100) / 100;

// Always shift the original anchor, so Jan 31 -> Feb 28 -> Mar 31.
export function monthAt(anchor: string, n: number) {
  const [year, month, day] = anchor.split("-").map(Number);
  const last = new Date(Date.UTC(year, month + n, 0));
  last.setUTCDate(Math.min(day, last.getUTCDate()));
  return last.toISOString().slice(0, 10);
}

function age(origin: string, date: string) {
  const a = new Date(origin),
    b = new Date(date);
  let months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth();
  if (monthAt(origin, months) > date) months--;
  const start = Date.parse(monthAt(origin, months)),
    end = Date.parse(monthAt(origin, months + 1));
  return (months + (b.getTime() - start) / (end - start)) / 12;
}

// Re-anchor at each appraisal without resetting the age of a used vehicle.
// Rates are effective annual losses. The last tier repeats indefinitely.
export function assetHistory(asset: PersonalAsset, today: string): SeriesPoint[] {
  const { purchase, registered, price, rates, method } = asset;
  if (today < purchase) return [];
  const anchors = new Map(asset.valuations.map((v) => [v.date, v.value]));
  const dates = new Set([purchase, today, ...anchors.keys()]);
  if (method !== "manual") {
    for (let i = 1; monthAt(purchase, i) < today; i++) dates.add(monthAt(purchase, i));
  }
  let base = price,
    from = age(registered, purchase);
  return [...dates]
    .filter((d) => d <= today)
    .sort()
    .map((date) => {
      const to = age(registered, date);
      const appraisal = anchors.get(date);
      if (appraisal !== undefined) {
        base = appraisal;
        from = to;
      }
      let value = base;
      if (method === "linear") value -= asset.annualLoss * (to - from);
      if (method === "tiered" || method === "percentage") {
        for (let year = from; year < to;) {
          const next = Math.min(to, Math.floor(year) + 1);
          const index = method === "tiered" ? Math.min(Math.floor(year), rates.length - 1) : 0;
          value *= Math.pow(1 - rates[index], next - year);
          year = next;
        }
      }
      return { date, close: cents(Math.max(Math.min(base, asset.floor), value)) };
    });
}

export interface LoanRow {
  date: string;
  kind: "payment" | "balance" | "shorten" | "reduce";
  payment: number;
  interest: number;
  balance: number;
}

// The balloon is additional principal due with the final regular payment.
// Fees paid upfront do not form part of outstanding principal.
export function loanSchedule(loan: PersonalLoan): LoanRow[] {
  const { rate, principal, months, first, balloon } = loan;
  let balance = principal,
    remaining = months;
  const installment = () => {
    const residual = Math.min(balloon, balance);
    return cents(monthlyPayment(balance - residual, rate, remaining) + (residual * rate) / 12);
  };
  let due = installment();
  const events = [...loan.events].sort((a, b) => a.date.localeCompare(b.date));
  const rows: LoanRow[] = [];
  let index = 0;
  function applyBefore(limit: string) {
    while (index < events.length && events[index].date < limit) {
      const { amount, date, mode } = events[index++];
      const payment = mode === "balance" ? 0 : Math.min(amount, balance);
      balance = mode === "balance" ? amount : cents(balance - payment);
      if (mode === "shorten" && balance > 0) {
        // Keep the monthly payment and bring the balloon forward. Subsequent
        // changes to the installment must use this shorter term as well.
        let projected = balance;
        for (let n = 1; n < remaining; n++) {
          projected = cents(projected + cents((projected * rate) / 12) - due);
          if (projected <= balloon) {
            remaining = n;
            break;
          }
        }
      } else if (remaining > 0) {
        due = installment();
      }
      rows.push({ date, kind: mode, payment, interest: 0, balance });
    }
  }
  for (let i = 0; i < months; i++) {
    const date = monthAt(first, i);
    applyBefore(date);
    if (remaining === 0) break;
    remaining--;
    if (!balance) continue;
    const interest = cents((balance * rate) / 12);
    const paid = remaining === 0 ? balance : Math.min(balance, Math.max(0, cents(due - interest)));
    balance = cents(balance - paid);
    rows.push({ date, kind: "payment", payment: cents(interest + paid), interest, balance });
  }
  // Corrections on an installment date refer to its closing balance.
  applyBefore("9999-12-31");
  return rows;
}

export function personalSnapshot(item: PersonalItem, today: string) {
  const values = item.asset ? assetHistory(item.asset, today) : [];
  const value = values.at(-1)?.close ?? 0;
  const schedule = item.loan ? loanSchedule(item.loan) : [];
  const balances = new Map<string, number>();
  if (item.loan && item.loan.start <= today) balances.set(item.loan.start, item.loan.principal);
  for (const row of schedule) if (row.date <= today) balances.set(row.date, row.balance);
  const debt = [...balances.values()].at(-1) ?? 0;
  if (balances.size) balances.set(today, debt);
  const history = mergeSeries(
    values,
    Array.from(balances, ([date, b]) => ({ date, close: b === 0 ? 0 : -b })),
  );
  return { value, debt, net: cents(value - debt), history, schedule };
}

export function personalSummary(items: PersonalItem[], today: string) {
  const snapshots = items.map((x) => personalSnapshot(x, today));
  const value = cents(snapshots.reduce((s, x) => s + x.value, 0));
  const debt = cents(snapshots.reduce((s, x) => s + x.debt, 0));
  return {
    summary: { value, debt, net: cents(value - debt), count: items.length },
    history: mergeSeries(...snapshots.map((x) => x.history)),
    snapshots,
  };
}
