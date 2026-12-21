// Wallet domain: cash deposits and withdrawals.
// Single source of truth for available cash. This service never touches the
// investments or real-estate domains.
//
// Movements dated in the future are scheduled: they are listed, but do not
// count towards the balance or its history until their date arrives.

import { scopedDb } from "@/lib/scoped-db";
import type { SeriesPoint } from "@/lib/series";

export interface WalletSummary {
  balance: number;
  totalDeposits: number;
  totalWithdrawals: number;
  /** All movements, scheduled ones included. */
  movementsCount: number;
  /** Net amount of the movements dated after today. */
  scheduledAmount: number;
  lastMovementDate: string | null; // YYYY-MM-DD
}

export interface SerializedCashMovement {
  id: string;
  type: "DEPOSIT" | "WITHDRAWAL";
  date: string; // ISO
  amount: number;
  note: string | null;
  createdAt: string;
  /** Dated after today, so not in the balance yet. */
  isScheduled: boolean;
}

/** Movement dates are stored as UTC midnight, so "today" is the UTC day. */
function startOfToday(): Date {
  return new Date(`${new Date().toISOString().split("T")[0]}T00:00:00Z`);
}

/** Whether a movement is dated after today and so not in the balance yet. */
export function isScheduled(date: Date): boolean {
  return date > startOfToday();
}

/**
 * Balance and totals as of today. Balance = deposits − withdrawals.
 */
export async function getWalletSummary(userId: string): Promise<WalletSummary> {
  const sdb = scopedDb(userId);
  const today = startOfToday();
  const [deposits, withdrawals, scheduled, count, last] = await Promise.all([
    sdb.cashMovement.aggregate({
      where: { type: "DEPOSIT", date: { lte: today } },
      _sum: { amount: true },
    }),
    sdb.cashMovement.aggregate({
      where: { type: "WITHDRAWAL", date: { lte: today } },
      _sum: { amount: true },
    }),
    sdb.cashMovement.findMany({
      where: { date: { gt: today } },
      select: { type: true, amount: true },
    }),
    sdb.cashMovement.count(),
    sdb.cashMovement.findFirst({
      where: { date: { lte: today } },
      orderBy: { date: "desc" },
      select: { date: true },
    }),
  ]);

  const totalDeposits = Number(deposits._sum.amount ?? 0);
  const totalWithdrawals = Number(withdrawals._sum.amount ?? 0);

  return {
    balance: totalDeposits - totalWithdrawals,
    totalDeposits,
    totalWithdrawals,
    movementsCount: count,
    scheduledAmount: scheduled.reduce(
      (sum, m) => sum + (m.type === "DEPOSIT" ? Number(m.amount) : -Number(m.amount)),
      0
    ),
    lastMovementDate: last ? last.date.toISOString().split("T")[0] : null,
  };
}

/**
 * All movements, newest first.
 */
export async function getCashMovements(
  userId: string
): Promise<SerializedCashMovement[]> {
  const movements = await scopedDb(userId).cashMovement.findMany({
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
  });

  return movements.map((m) => ({
    id: m.id,
    type: m.type,
    date: m.date.toISOString(),
    amount: Number(m.amount),
    note: m.note,
    createdAt: m.createdAt.toISOString(),
    isScheduled: isScheduled(m.date),
  }));
}

/**
 * Cumulative balance up to today, as { date, close }[] points compatible with
 * the shared PriceChart component.
 */
export async function getWalletBalanceHistory(
  userId: string
): Promise<SeriesPoint[]> {
  const movements = await scopedDb(userId).cashMovement.findMany({
    where: { date: { lte: startOfToday() } },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    select: { type: true, date: true, amount: true },
  });

  if (movements.length === 0) return [];

  // One point per day with the end-of-day running balance.
  const byDate = new Map<string, number>();
  let balance = 0;
  for (const m of movements) {
    const dateStr = m.date.toISOString().split("T")[0];
    const signed = m.type === "DEPOSIT" ? Number(m.amount) : -Number(m.amount);
    balance += signed;
    byDate.set(dateStr, Math.round(balance * 100) / 100);
  }

  return Array.from(byDate.entries())
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([date, close]) => ({ date, close }));
}
