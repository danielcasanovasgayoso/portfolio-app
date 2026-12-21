// Holdings: each asset's position, derived from the user's transactions.

import { db } from "@/lib/db";
import { scopedDb } from "@/lib/scoped-db";
import { Decimal } from "@prisma/client/runtime/client";
import type { Prisma } from "@prisma/client";
import { computeHolding, type HoldingTransaction } from "./holdings.calc";
import { computeTaxLots, costOf, type LotTransaction } from "./tax-lots.calc";

// Either the root client or an interactive-transaction client. Accepting both
// lets callers run a recalculation inside a larger transaction (so a write and
// its holding update commit or roll back together).
type PrismaClientOrTx = typeof db | Prisma.TransactionClient;

/** Transaction row fields the tax-lot walk needs. */
type LotTransactionRow = Prisma.TransactionGetPayload<{
  select: {
    id: true;
    assetId: true;
    type: true;
    date: true;
    shares: true;
    pricePerShare: true;
    totalAmount: true;
  };
}>;

export function toLotTransaction(t: LotTransactionRow): LotTransaction {
  return {
    id: t.id,
    assetId: t.assetId,
    type: t.type,
    date: t.date.toISOString().split("T")[0],
    shares: Number(t.shares),
    pricePerShare: t.pricePerShare === null ? null : Number(t.pricePerShare),
    totalAmount: Number(t.totalAmount),
  };
}

/** Fills a missing price with the one the total amount implies. */
function withPrice<T extends HoldingTransaction & { totalAmount: Decimal }>(t: T): T {
  if (t.pricePerShare?.greaterThan(0) || !t.shares.greaterThan(0)) return t;
  return { ...t, pricePerShare: t.totalAmount.div(t.shares) };
}

/**
 * Recomputes every holding of a user with the provided client and writes the
 * ones that changed. Assumes it already runs inside a transaction.
 *
 * All assets are recomputed together because a transfer between funds carries
 * its cost basis along: editing a purchase in one fund changes the cost of the
 * fund the money moved to later.
 */
async function persistHoldings(client: PrismaClientOrTx, userId: string): Promise<void> {
  // One query at a time: an interactive transaction uses a single connection.
  // Ordered chronologically so FIFO lots are consumed oldest-first.
  const transactions = await client.transaction.findMany({
    where: { userId },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
  });
  const assets = await client.asset.findMany({
    where: { userId },
    select: {
      id: true,
      manualPricing: true,
      prices: { orderBy: { date: "desc" }, take: 1, select: { close: true } },
    },
  });
  const current = await client.holding.findMany({ where: { userId } });

  const { lots } = computeTaxLots(transactions.map(toLotTransaction));
  const currentByAsset = new Map(current.map((h) => [h.assetId, h]));
  const closed: string[] = [];

  for (const asset of assets) {
    const { totalShares, totalCostBasis: bookValue } = computeHolding(
      transactions.filter((t) => t.assetId === asset.id).map(withPrice)
    );
    const existing = currentByAsset.get(asset.id);

    if (totalShares.equals(0)) {
      if (existing) closed.push(asset.id);
      continue;
    }

    const costBasis = new Decimal(costOf(lots.get(asset.id) ?? []).toFixed(4));
    const latestPrice = asset.prices[0]?.close;
    // Without a market price, units are worth what the last operations paid for
    // them. That is not the cost basis: a transfer keeps the original cost.
    const marketValue = (
      asset.manualPricing || !latestPrice ? bookValue : totalShares.times(latestPrice)
    ).toDecimalPlaces(4);

    const unchanged =
      existing?.shares.equals(totalShares) &&
      existing.costBasis.equals(costBasis) &&
      existing.marketValue?.equals(marketValue);
    if (unchanged) continue;

    const data = {
      shares: totalShares,
      costBasis,
      avgPrice: costBasis.div(totalShares).toDecimalPlaces(8),
      marketValue,
      unrealizedGain: marketValue.minus(costBasis),
      lastCalculatedAt: new Date(),
    };
    await client.holding.upsert({
      where: { assetId: asset.id },
      update: data,
      create: { userId, assetId: asset.id, ...data },
    });
  }

  if (closed.length > 0) {
    await client.holding.deleteMany({ where: { userId, assetId: { in: closed } } });
  }
}

/**
 * Recalculates a user's holdings after their transactions changed.
 *
 * When `client` is supplied (an interactive-transaction client), the work joins
 * that transaction so the triggering write and the holding update are atomic.
 * When omitted, a dedicated transaction is opened.
 */
export async function recalculateHoldings(
  userId: string,
  client?: Prisma.TransactionClient
): Promise<void> {
  if (client) {
    await persistHoldings(client, userId);
    return;
  }

  await db.$transaction((tx) => persistHoldings(tx, userId));
}

/**
 * Updates market value and unrealized gains for a holding.
 *
 * Holding has a `@unique assetId` (1:1 with Asset), so it is addressed by that
 * unique key rather than a userId filter. The assetId always originates from
 * the user's own asset (resolved upstream), so these by-key writes stay on the
 * raw client — `scopedDb` rejects findUnique/update by design.
 */
export async function updateHoldingMarketValue(
  assetId: string,
  currentPrice: Decimal
): Promise<void> {
  const holding = await db.holding.findUnique({ where: { assetId } });

  if (!holding || holding.shares.equals(0)) {
    return;
  }

  const marketValue = holding.shares.times(currentPrice);
  const unrealizedGain = marketValue.minus(holding.costBasis);

  await db.holding.update({
    where: { assetId },
    data: {
      marketValue,
      unrealizedGain,
    },
  });
}

/**
 * Gets holding summary for an asset
 */
export async function getHoldingSummary(userId: string, assetId: string) {
  const holding = await scopedDb(userId).holding.findFirst({
    where: { assetId },
    include: { asset: true },
  });

  if (!holding) {
    return null;
  }

  const unrealizedGainPercent =
    holding.costBasis.greaterThan(0) && holding.unrealizedGain
      ? holding.unrealizedGain.div(holding.costBasis).times(100)
      : null;

  return {
    ...holding,
    unrealizedGainPercent,
  };
}
