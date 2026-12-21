import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

type Row = {
  id: string;
  type: "DEPOSIT" | "WITHDRAWAL";
  date: Date;
  amount: number;
  note: string | null;
  createdAt: Date;
};
type DateFilter = { lte?: Date; gt?: Date };
type Where = { type?: Row["type"]; date?: DateFilter };

const rows: Row[] = [
  row("a", "DEPOSIT", "2026-12-01", 500),
  row("b", "WITHDRAWAL", "2026-12-21", 100),
  row("c", "DEPOSIT", "2027-01-10", 250),
];

function row(id: string, type: Row["type"], date: string, amount: number): Row {
  const day = new Date(`${date}T00:00:00Z`);
  return { id, type, date: day, amount, note: null, createdAt: day };
}

function matching(where: Where = {}): Row[] {
  return rows.filter(
    (r) =>
      (!where.type || r.type === where.type) &&
      (!where.date?.lte || r.date <= where.date.lte) &&
      (!where.date?.gt || r.date > where.date.gt)
  );
}

vi.mock("@/lib/scoped-db", () => ({
  scopedDb: () => ({
    cashMovement: {
      aggregate: async ({ where }: { where: Where }) => ({
        _sum: { amount: matching(where).reduce((s, r) => s + r.amount, 0) },
      }),
      count: async () => rows.length,
      findFirst: async ({ where }: { where: Where }) => matching(where).at(-1) ?? null,
      findMany: async ({ where }: { where?: Where } = {}) => matching(where),
    },
  }),
}));

const { getWalletSummary, getWalletBalanceHistory, getCashMovements } = await import(
  "./wallet.service"
);

describe("wallet as of today", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-21T09:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("leaves movements dated in the future out of the balance", async () => {
    expect(await getWalletSummary("user")).toEqual({
      balance: 400,
      totalDeposits: 500,
      totalWithdrawals: 100,
      movementsCount: 3,
      scheduledAmount: 250,
      lastMovementDate: "2026-12-21",
    });
  });

  it("counts them once their day arrives", async () => {
    vi.setSystemTime(new Date("2027-01-10T00:00:00Z"));
    const summary = await getWalletSummary("user");
    expect(summary.balance).toBe(650);
    expect(summary.scheduledAmount).toBe(0);
  });

  it("ends the balance history today", async () => {
    expect(await getWalletBalanceHistory("user")).toEqual([
      { date: "2026-12-01", close: 500 },
      { date: "2026-12-21", close: 400 },
    ]);
  });

  it("still lists them, flagged as scheduled", async () => {
    const movements = await getCashMovements("user");
    expect(movements.map((m) => m.isScheduled)).toEqual([false, false, true]);
  });
});
