import { describe, it, expect, vi, beforeEach } from "vitest";
import { Decimal } from "@prisma/client/runtime/client";
import type { TransactionType } from "@prisma/client";

vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/scoped-db", () => ({ scopedDb: vi.fn() }));

const { recalculateHoldings } = await import("./holdings.service");

type HoldingRow = {
  assetId: string;
  shares: Decimal;
  costBasis: Decimal;
  marketValue: Decimal | null;
  unrealizedGain: Decimal | null;
};

const state = {
  transactions: [] as object[],
  assets: [] as { id: string; manualPricing: boolean; prices: { close: Decimal }[] }[],
  holdings: new Map<string, HoldingRow>(),
};
const upsert = vi.fn(async ({ where, create }: { where: { assetId: string }; create: HoldingRow }) => {
  state.holdings.set(where.assetId, create);
});

// The subset of the Prisma transaction client the recalculation uses.
const client = {
  transaction: { findMany: async () => state.transactions },
  asset: { findMany: async () => state.assets },
  holding: {
    findMany: async () => [...state.holdings.values()],
    upsert,
    deleteMany: async ({ where }: { where: { assetId: { in: string[] } } }) => {
      for (const id of where.assetId.in) state.holdings.delete(id);
    },
  },
} as unknown as Parameters<typeof recalculateHoldings>[1];

function tx(date: string, type: TransactionType, assetId: string, shares: number, total: number) {
  return {
    id: `${assetId}-${date}-${type}`,
    assetId,
    type,
    date: new Date(`${date}T00:00:00Z`),
    shares: new Decimal(shares),
    pricePerShare: shares > 0 ? new Decimal(total).div(shares) : null,
    totalAmount: new Decimal(total),
  };
}

const priced = (id: string, close: number) => ({
  id,
  manualPricing: false,
  prices: [{ close: new Decimal(close) }],
});
const manual = (id: string) => ({ id, manualPricing: true, prices: [] });

describe("recalculateHoldings", () => {
  beforeEach(() => {
    state.holdings.clear();
    upsert.mockClear();
    state.transactions = [
      tx("2025-01-01", "BUY", "a", 10, 1000),
      tx("2025-06-01", "TRANSFER_OUT", "a", 10, 1500),
      tx("2025-06-03", "TRANSFER_IN", "b", 30, 1500),
    ];
    state.assets = [priced("a", 150), priced("b", 60)];
  });

  it("keeps the original cost in the fund the money moved to", async () => {
    state.holdings.set("a", {
      assetId: "a",
      shares: new Decimal(10),
      costBasis: new Decimal(1000),
      marketValue: null,
      unrealizedGain: null,
    });
    await recalculateHoldings("user", client);

    expect([...state.holdings.keys()]).toEqual(["b"]); // "a" was emptied
    const b = state.holdings.get("b")!;
    expect(b.costBasis.toNumber()).toBe(1000);
    expect(b.marketValue!.toNumber()).toBe(1800);
    expect(b.unrealizedGain!.toNumber()).toBe(800);
  });

  it("values units without a market price at the transfer price, not the cost", async () => {
    state.assets = [manual("a"), manual("b")];
    await recalculateHoldings("user", client);
    const b = state.holdings.get("b")!;
    expect(b.costBasis.toNumber()).toBe(1000);
    expect(b.marketValue!.toNumber()).toBe(1500);
  });

  it("writes nothing when nothing changed", async () => {
    await recalculateHoldings("user", client);
    expect(upsert).toHaveBeenCalledTimes(1);
    await recalculateHoldings("user", client);
    expect(upsert).toHaveBeenCalledTimes(1);
  });
});
