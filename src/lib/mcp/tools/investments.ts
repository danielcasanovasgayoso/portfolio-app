// Investments domain: assets, holdings, transactions, performance, prices.

import { z } from "zod";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { scopedDb } from "@/lib/scoped-db";
import { enforceRateLimit } from "@/lib/rate-limit";
import { AssetClassEnum, TransactionTypeEnum } from "@/lib/validators";
import {
  getAssetPerformance,
  getAssetTransactions,
  getHoldingById,
  getPortfolioData,
  getPortfolioPerformance,
} from "@/services/portfolio.service";
import {
  backfillAllHistoricalPrices,
  getPriceHistory,
  refreshAllPrices,
} from "@/services/price.service";
import {
  createTransaction,
  deleteTransaction,
  getTransactions,
  updateTransaction,
} from "@/actions/transactions";
import { refreshSingleAssetPrice, updateAssetCategory } from "@/actions/assets";
import type { TransactionType } from "@prisma/client";
import { priceFromTotal } from "@/lib/transaction-amount";
import type { Holding } from "@/types/portfolio";
import type { SerializedTransaction } from "@/types/transaction";
import {
  ToolError,
  dayString,
  decimalString,
  defineTool,
  granularitySchema,
  localDay,
  sampleSeries,
  toDay,
  unwrap,
  utcDay,
  type ToolContext,
} from "../define-tool";

const ASSET_REF_DESCRIPTION = "Asset id, ISIN, ticker or a unique part of its name (see list_assets).";

/** Finds one of the user's assets by id, ISIN, ticker or a unique name match. */
async function findAsset(userId: string, ref: string) {
  const value = ref.trim();
  const sdb = scopedDb(userId);
  const exact = await sdb.asset.findFirst({
    where: {
      OR: [
        { id: value },
        { isin: value.toUpperCase() },
        { ticker: { equals: value, mode: "insensitive" } },
      ],
    },
  });
  if (exact) return exact;

  const byName = await sdb.asset.findMany({
    where: { name: { contains: value, mode: "insensitive" } },
    take: 6,
  });
  if (byName.length === 1) return byName[0];
  if (byName.length > 1) {
    throw new ToolError(
      `"${ref}" matches several assets: ${byName.map((a) => `${a.name} (${a.isin})`).join(", ")}. ` +
        "Use the ISIN or id."
    );
  }
  throw new ToolError(`No asset matches "${ref}". Use list_assets to see the user's assets.`);
}

function compactHolding(h: Holding, totalValue: number) {
  return {
    assetId: h.assetId,
    holdingId: h.id,
    name: h.name,
    isin: h.isin,
    ticker: h.ticker,
    category: h.category,
    shares: h.shares,
    avgPrice: h.avgPrice,
    currentPrice: h.currentPrice,
    priceDate: h.priceDate,
    costBasis: h.costBasis,
    marketValue: h.marketValue,
    gainLoss: h.gainLoss,
    gainLossPercent: h.gainLossPercent,
    weight: totalValue > 0 ? h.marketValue / totalValue : 0,
    manualPricing: !!h.manualPricing,
  };
}

function compactTransaction(t: SerializedTransaction) {
  return {
    id: t.id,
    date: t.date.slice(0, 10),
    type: t.type,
    asset: { id: t.asset.id, name: t.asset.name, isin: t.asset.isin },
    shares: t.shares,
    pricePerShare: t.pricePerShare,
    totalAmount: t.totalAmount,
    fees: t.fees,
    imported: !!t.gmailMessageId,
  };
}

const optionalPositive = z.number().positive().optional();

const SHARE_MOVING_TYPES = new Set(["BUY", "SELL", "TRANSFER_IN", "TRANSFER_OUT"]);

/**
 * Price per share when the caller gave only the total, by the app's own
 * convention (see transaction-amount.ts).
 */
function derivePricePerShare(input: {
  type: TransactionType;
  shares: number;
  total_amount: number;
  fees?: number;
  price_per_share?: number;
}): number | undefined {
  if (input.price_per_share !== undefined) return input.price_per_share;
  if (!SHARE_MOVING_TYPES.has(input.type) || input.shares <= 0) return undefined;
  const price = priceFromTotal(input.type, input.shares, input.total_amount, input.fees);
  return price > 0 ? price : undefined;
}

export function registerInvestmentTools(ctx: ToolContext) {
  const userId = ctx.user.id;

  // ----- Reads -------------------------------------------------------------

  defineTool(
    ctx,
    "list_holdings",
    {
      title: "Investment holdings",
      description:
        "Current positions (shares > 0) with tax cost basis (FIFO, purchase fees " +
        "included, original cost kept through fund transfers), market value, " +
        "unrealized gain and portfolio weight, plus totals per asset class. " +
        "gainLossPercent and weight are fractions (0.05 = 5%).",
      inputSchema: z.object({
        category: AssetClassEnum.optional().describe("Only this asset class."),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ category }) => {
      const data = await getPortfolioData(userId);
      const all = [
        ...data.holdings.funds,
        ...data.holdings.etfs,
        ...data.holdings.stocks,
        ...data.holdings.pensions,
      ];
      const totalValue = data.totals.total?.marketValue ?? 0;
      return {
        currency: "EUR",
        totals: data.totals,
        holdings: all
          .filter((h) => !category || h.category === category)
          .sort((a, b) => b.marketValue - a.marketValue)
          .map((h) => compactHolding(h, totalValue)),
      };
    }
  );

  defineTool(
    ctx,
    "list_assets",
    {
      title: "Assets",
      description:
        "Every asset the user has recorded (including sold-out ones), with ids " +
        "needed by other tools. Optionally filtered by a text search.",
      inputSchema: z.object({
        query: z.string().optional().describe("Matches name, ISIN or ticker (case-insensitive)."),
        only_held: z.boolean().default(false).describe("Only assets with shares > 0."),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ query, only_held }) => {
      const q = query?.trim();
      const assets = await scopedDb(userId).asset.findMany({
        where: {
          ...(q && {
            OR: [
              { name: { contains: q, mode: "insensitive" as const } },
              { isin: { contains: q, mode: "insensitive" as const } },
              { ticker: { contains: q, mode: "insensitive" as const } },
            ],
          }),
          ...(only_held && { holding: { shares: { gt: 0 } } }),
        },
        include: { holding: { select: { shares: true } } },
        orderBy: { name: "asc" },
      });
      return assets.map((a) => ({
        id: a.id,
        name: a.name,
        isin: a.isin,
        ticker: a.ticker,
        category: a.category,
        currency: a.currency,
        manualPricing: a.manualPricing,
        shares: a.holding ? Number(a.holding.shares) : 0,
      }));
    }
  );

  defineTool(
    ctx,
    "get_asset",
    {
      title: "Asset detail",
      description:
        "One asset: position, valuation, cash-flow profit (including sales, " +
        "dividends and fees), money-weighted return and its latest transactions.",
      inputSchema: z.object({ asset: z.string().describe(ASSET_REF_DESCRIPTION) }),
      annotations: { readOnlyHint: true },
    },
    async ({ asset: ref }) => {
      const asset = await findAsset(userId, ref);
      const holdingRow = await scopedDb(userId).holding.findFirst({
        where: { assetId: asset.id },
        select: { id: true },
      });
      const holding = holdingRow ? await getHoldingById(userId, holdingRow.id) : null;
      const valuationDate = holding?.priceDate ?? toDay(new Date());
      const [transactions, performance] = await Promise.all([
        getAssetTransactions(userId, asset.id),
        holding && !holding.manualPricing
          ? getAssetPerformance(userId, asset.id, holding.marketValue, valuationDate)
          : Promise.resolve(null),
      ]);

      return {
        asset: {
          id: asset.id,
          name: asset.name,
          isin: asset.isin,
          ticker: asset.ticker,
          category: asset.category,
          currency: asset.currency,
          manualPricing: asset.manualPricing,
        },
        position: holding
          ? {
              shares: holding.shares,
              avgPrice: holding.avgPrice,
              costBasis: holding.costBasis,
              currentPrice: holding.currentPrice,
              priceDate: holding.priceDate,
              marketValue: holding.marketValue,
              gainLoss: holding.gainLoss,
              gainLossPercent: holding.gainLossPercent,
            }
          : null,
        performance,
        recentTransactions: transactions,
      };
    }
  );

  defineTool(
    ctx,
    "list_transactions",
    {
      title: "Investment transactions",
      description: "Investment transactions, newest first, with filters and pagination.",
      inputSchema: z.object({
        types: z.array(TransactionTypeEnum).optional(),
        asset: z.string().optional().describe(ASSET_REF_DESCRIPTION),
        from: dayString.optional().describe("First day, inclusive (YYYY-MM-DD)."),
        to: dayString.optional().describe("Last day, inclusive (YYYY-MM-DD)."),
        page: z.number().int().min(1).default(1),
        per_page: z.number().int().min(1).max(100).default(50),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ types, asset, from, to, page, per_page }) => {
      const assetId = asset ? (await findAsset(userId, asset)).id : undefined;
      const result = await getTransactions({
        types,
        assetId,
        dateFrom: from ? utcDay(from) : undefined,
        dateTo: to ? utcDay(to) : undefined,
        page,
        perPage: per_page,
      });
      return {
        total: result.total,
        page: result.page,
        totalPages: result.totalPages,
        transactions: result.data.map(compactTransaction),
      };
    }
  );

  defineTool(
    ctx,
    "get_performance",
    {
      title: "Portfolio performance",
      description:
        "Return metrics of the investments portfolio for YTD, the last year and " +
        "since the start: time-weighted return (twr), money-weighted return " +
        "(mwr, XIRR), profit and net flows, compared with the benchmark; plus " +
        "the market result of each of the last 12 months. Rates are fractions; " +
        "periods of a year or more are annualized.",
      inputSchema: z.object({
        series: z
          .enum(["none", "daily", "weekly", "monthly"])
          .default("none")
          .describe("Include value / invested / benchmark series at this granularity."),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ series }) => {
      const data = await getPortfolioPerformance(userId);
      return {
        currency: "EUR",
        benchmark: data.benchmarkName,
        periods: data.periods,
        months: data.months,
        ...(series !== "none" && {
          series: sampleSeries(data.series, granularitySchema.parse(series)).map((p) => ({
            date: p.date,
            value: p.close,
            invested: p.invested,
            benchmark: p.benchmark,
          })),
        }),
      };
    }
  );

  defineTool(
    ctx,
    "get_price_history",
    {
      title: "Price history",
      description: "Stored closing prices of one asset, sampled at the chosen granularity.",
      inputSchema: z.object({
        asset: z.string().describe(ASSET_REF_DESCRIPTION),
        from: dayString.optional(),
        to: dayString.optional(),
        granularity: granularitySchema.default("weekly"),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ asset: ref, from, to, granularity }) => {
      const asset = await findAsset(userId, ref);
      const prices = await getPriceHistory(asset.id, {
        from: from ? utcDay(from) : undefined,
        to: to ? utcDay(to) : undefined,
      });
      const points = prices.map((p) => ({ date: toDay(p.date), close: p.close }));
      return {
        asset: { id: asset.id, name: asset.name, ticker: asset.ticker, currency: asset.currency },
        points: sampleSeries(points, granularity),
      };
    }
  );

  // ----- Writes ------------------------------------------------------------

  defineTool(
    ctx,
    "add_transaction",
    {
      title: "Add investment transaction",
      description:
        "Records a BUY, SELL, TRANSFER_IN, TRANSFER_OUT, DIVIDEND or FEE and " +
        "recalculates the holding. Give either `asset` (an existing asset) or " +
        "`new_asset` (creates it; without an ISIN it is valued at cost). " +
        "`sync_wallet` mirrors the cash in the wallet (BUY → withdrawal, SELL → deposit).",
      inputSchema: z
        .object({
          asset: z.string().optional().describe(ASSET_REF_DESCRIPTION),
          new_asset: z
            .object({
              name: z.string().min(1),
              isin: z.string().optional(),
              category: AssetClassEnum.default("FUND"),
            })
            .optional(),
          type: TransactionTypeEnum,
          date: dayString,
          shares: z.number().nonnegative().describe("Units bought/sold/transferred (0 for dividends and fees)."),
          price_per_share: optionalPositive.describe(
            "Omit to derive it from the total amount and fees."
          ),
          total_amount: z
            .number()
            .nonnegative()
            .describe(
              "Cash moved, in the asset's currency: shares × price, plus fees when buying " +
                "or minus fees when selling."
            ),
          fees: z.number().nonnegative().optional(),
          sync_wallet: z.boolean().default(false),
        })
        .refine((v) => !!v.asset !== !!v.new_asset, {
          message: "Give exactly one of asset or new_asset",
        }),
    },
    async (input) => {
      const assetId = input.asset ? (await findAsset(userId, input.asset)).id : "__new__";
      const pricePerShare = derivePricePerShare(input);
      const tx = unwrap(
        await createTransaction({
          assetId,
          newAssetName: input.new_asset?.name,
          newAssetIsin: input.new_asset?.isin,
          newAssetCategory: input.new_asset?.category,
          type: input.type,
          date: localDay(input.date),
          shares: decimalString(input.shares),
          pricePerShare: pricePerShare !== undefined ? decimalString(pricePerShare) : undefined,
          totalAmount: decimalString(input.total_amount, 4),
          fees: input.fees !== undefined ? decimalString(input.fees, 4) : undefined,
          walletSync: input.sync_wallet,
        })
      );
      return compactTransaction(tx);
    }
  );

  defineTool(
    ctx,
    "update_transaction",
    {
      title: "Update investment transaction",
      description:
        "Changes fields of a transaction and recalculates the affected holdings. " +
        "Fields left out keep their value.",
      inputSchema: z.object({
        id: z.string().describe("Transaction id, from list_transactions."),
        asset: z.string().optional().describe(ASSET_REF_DESCRIPTION),
        type: TransactionTypeEnum.optional(),
        date: dayString.optional(),
        shares: z.number().positive().optional(),
        price_per_share: z.number().positive().nullable().optional().describe("null clears it."),
        total_amount: z.number().positive().optional(),
        fees: z.number().nonnegative().optional(),
      }),
      annotations: { idempotentHint: true },
    },
    async ({ id, asset, ...c }) => {
      const tx = unwrap(
        await updateTransaction(id, {
          ...(asset && { assetId: (await findAsset(userId, asset)).id }),
          ...(c.type && { type: c.type }),
          ...(c.date && { date: localDay(c.date) }),
          ...(c.shares !== undefined && { shares: decimalString(c.shares) }),
          ...(c.price_per_share !== undefined && {
            pricePerShare: c.price_per_share === null ? "" : decimalString(c.price_per_share),
          }),
          ...(c.total_amount !== undefined && { totalAmount: decimalString(c.total_amount, 4) }),
          ...(c.fees !== undefined && { fees: decimalString(c.fees, 4) }),
        })
      );
      return compactTransaction(tx);
    }
  );

  defineTool(
    ctx,
    "delete_transaction",
    {
      title: "Delete investment transaction",
      description: "Deletes a transaction permanently and recalculates the holding.",
      inputSchema: z.object({ id: z.string().describe("Transaction id, from list_transactions.") }),
      annotations: { destructiveHint: true, idempotentHint: true },
    },
    async ({ id }) => unwrap(await deleteTransaction(id))
  );

  defineTool(
    ctx,
    "set_asset_category",
    {
      title: "Set asset class",
      description: "Reclassifies an asset (FUND, ETF, STOCK or PENSION).",
      inputSchema: z.object({
        asset: z.string().describe(ASSET_REF_DESCRIPTION),
        category: AssetClassEnum,
      }),
      annotations: { idempotentHint: true },
    },
    async ({ asset, category }) => {
      const found = await findAsset(userId, asset);
      unwrap(await updateAssetCategory(found.id, category));
      return { assetId: found.id, category };
    }
  );

  defineTool(
    ctx,
    "refresh_prices",
    {
      title: "Refresh prices",
      description:
        "Fetches the latest market prices from the price provider, for one " +
        "asset or for every held asset, and updates the valuations.",
      inputSchema: z.object({
        asset: z.string().optional().describe(`${ASSET_REF_DESCRIPTION} Omit to refresh all.`),
        force: z.boolean().default(false).describe("Ignore the price cache."),
      }),
      annotations: { idempotentHint: true, openWorldHint: true },
    },
    async ({ asset, force }) => {
      if (asset) {
        const found = await findAsset(userId, asset);
        const { price } = unwrap(await refreshSingleAssetPrice(found.id));
        return { asset: found.name, price };
      }

      await enforceRateLimit("priceRefresh", userId);
      const result = await refreshAllPrices(userId, { resolveIsins: true, forceRefresh: force });
      revalidatePath("/summary");
      revalidatePath("/investments", "layout");
      // Same as the in-app refresh: fill gaps in the price history afterwards.
      after(async () => {
        try {
          await backfillAllHistoricalPrices(userId);
        } catch (error) {
          console.error("[mcp] Background backfill failed:", error);
        }
      });

      return {
        updated: result.updated,
        fromCache: result.fromCache,
        errors: result.errors,
        prices: result.results.map((r) => ({
          ticker: r.ticker,
          ok: r.success,
          price: r.price,
          error: r.error,
        })),
      };
    }
  );
}
