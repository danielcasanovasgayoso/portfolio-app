"use server";

import { backupItemSchema } from "@/lib/personal";
import { db } from "@/lib/db";
import { scopedDb } from "@/lib/scoped-db";
import { testApiKey } from "@/lib/eodhd";
import { revalidatePath } from "next/cache";
import { getUserId } from "@/lib/auth";
import { setUserLocale } from "@/i18n/locale";
import { isLocale, type Locale } from "@/i18n/config";
import { z } from "zod";
import { encryptIfConfigured, decryptIfEncrypted } from "@/lib/crypto";
import { clientErrorMessage, type ErrorCode } from "@/lib/errors";
import { encryptPlaintextSecrets } from "@/services/settings.service";
import { consumeRateLimit, RateLimitError } from "@/lib/rate-limit";

export interface SettingsData {
  eodhdApiKey: string | null;
  priceUpdateEnabled: boolean;
  priceCacheDurationMin: number;
  theme: string;
  locale: string;
  gmailConnected: boolean;
  lastGmailImport: string | null;
  benchmarkIsin: string | null;
}

export async function getSettings(): Promise<SettingsData> {
  const userId = await getUserId();

  const settings = await db.settings.findUnique({
    where: { userId },
  });
  if (settings) await encryptPlaintextSecrets(userId, settings);

  if (!settings) {
    // Create default settings if none exist
    const newSettings = await db.settings.create({
      data: { userId },
    });

    return {
      eodhdApiKey: null,
      priceUpdateEnabled: newSettings.priceUpdateEnabled,
      priceCacheDurationMin: newSettings.priceCacheDurationMin,
      theme: newSettings.theme,
      locale: newSettings.locale,
      gmailConnected: newSettings.gmailConnected,
      lastGmailImport: null,
      benchmarkIsin: null,
    };
  }

  return {
    // Decrypt then mask API key for display (only show last 4 chars)
    eodhdApiKey: settings.eodhdApiKey
      ? (() => {
          try {
            const decrypted = decryptIfEncrypted(settings.eodhdApiKey);
            return `${"•".repeat(20)}${decrypted.slice(-4)}`;
          } catch {
            return `${"•".repeat(20)}****`;
          }
        })()
      : null,
    priceUpdateEnabled: settings.priceUpdateEnabled,
    priceCacheDurationMin: settings.priceCacheDurationMin,
    theme: settings.theme,
    locale: settings.locale,
    gmailConnected: settings.gmailConnected,
    lastGmailImport: settings.lastGmailImport?.toISOString() || null,
    benchmarkIsin: settings.benchmarkIsin,
  };
}

export async function updateApiKey(
  type: "primary",
  apiKey: string
): Promise<{ success: boolean; error?: string; code?: ErrorCode }> {
  try {
    const userId = await getUserId();

    // Test the API key before saving
    const isValid = await testApiKey(apiKey);
    if (!isValid) {
      return { success: false, error: "Invalid API key", code: "INVALID_API_KEY" };
    }

    await db.settings.upsert({
      where: { userId },
      update: { eodhdApiKey: encryptIfConfigured(apiKey) },
      create: { userId, eodhdApiKey: encryptIfConfigured(apiKey) },
    });

    revalidatePath("/settings");
    return { success: true };
  } catch (error) {
    console.error("Failed to update API key:", error);
    return {
      success: false,
      error: clientErrorMessage(error, "Failed to update API key"),
    };
  }
}

export async function removeApiKey(): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    const userId = await getUserId();

    await db.settings.update({
      where: { userId },
      data: { eodhdApiKey: null },
    });

    revalidatePath("/settings");
    return { success: true };
  } catch (error) {
    console.error("Failed to remove API key:", error);
    return {
      success: false,
      error: clientErrorMessage(error, "Failed to remove API key"),
    };
  }
}

const ThemeSchema = z.enum(["light", "dark", "system"]);

export async function updateTheme(
  theme: "light" | "dark" | "system"
): Promise<{ success: boolean; error?: string; code?: ErrorCode }> {
  // Server actions accept any value from the client; the type is not a check.
  if (!ThemeSchema.safeParse(theme).success) {
    return { success: false, error: "Invalid theme", code: "VALIDATION_ERROR" };
  }

  try {
    const userId = await getUserId();

    await db.settings.upsert({
      where: { userId },
      update: { theme },
      create: { userId, theme },
    });

    revalidatePath("/settings");
    return { success: true };
  } catch (error) {
    console.error("Failed to update theme:", error);
    return {
      success: false,
      error: clientErrorMessage(error, "Failed to update theme"),
    };
  }
}

export async function updateLocale(
  locale: Locale
): Promise<{ success: boolean; error?: string; code?: ErrorCode }> {
  if (!isLocale(locale)) {
    return { success: false, error: "Invalid locale", code: "VALIDATION_ERROR" };
  }

  try {
    await setUserLocale(locale);
    revalidatePath("/summary");
    return { success: true };
  } catch (error) {
    console.error("Failed to update locale:", error);
    return {
      success: false,
      error: clientErrorMessage(error, "Failed to update locale"),
    };
  }
}

/**
 * Set the asset the investments performance is compared with, by ISIN, or
 * null for the default index. The asset must be one of the user's own with a
 * market price feed.
 */
export async function updateBenchmark(
  isin: string | null
): Promise<{ success: boolean; error?: string; code?: ErrorCode }> {
  try {
    const userId = await getUserId();

    if (isin !== null) {
      const asset = await scopedDb(userId).asset.findFirst({
        where: { isin, manualPricing: false, ticker: { not: null } },
        select: { id: true },
      });
      if (!asset) {
        return { success: false, error: "Asset not found", code: "ASSET_NOT_FOUND" };
      }
    }

    await db.settings.upsert({
      where: { userId },
      update: { benchmarkIsin: isin },
      create: { userId, benchmarkIsin: isin },
    });

    revalidatePath("/settings");
    revalidatePath("/investments/chart");
    return { success: true };
  } catch (error) {
    console.error("Failed to update benchmark:", error);
    return {
      success: false,
      error: clientErrorMessage(error, "Failed to update benchmark"),
    };
  }
}

const CACHE_DURATION_MIN = 1;
const CACHE_DURATION_MAX = 1440; // 24 hours

export async function updatePriceSettings(
  enabled: boolean,
  cacheDurationMin: number
): Promise<{ success: boolean; error?: string; code?: ErrorCode }> {
  if (
    !Number.isInteger(cacheDurationMin) ||
    cacheDurationMin < CACHE_DURATION_MIN ||
    cacheDurationMin > CACHE_DURATION_MAX
  ) {
    return {
      success: false,
      error: `Cache duration must be between ${CACHE_DURATION_MIN} and ${CACHE_DURATION_MAX} minutes`,
    };
  }

  try {
    const userId = await getUserId();

    await db.settings.upsert({
      where: { userId },
      update: {
        priceUpdateEnabled: enabled,
        priceCacheDurationMin: cacheDurationMin,
      },
      create: {
        userId,
        priceUpdateEnabled: enabled,
        priceCacheDurationMin: cacheDurationMin,
      },
    });

    revalidatePath("/settings");
    return { success: true };
  } catch (error) {
    console.error("Failed to update price settings:", error);
    return {
      success: false,
      error: clientErrorMessage(error, "Failed to update settings"),
    };
  }
}

export async function resetDatabase(): Promise<{
  success: boolean;
  error?: string;
  code?: ErrorCode;
}> {
  try {
    const userId = await getUserId();

    // Each deleteMany runs independently to avoid Supabase pooler's
    // idle_in_transaction_session_timeout on accounts with many rows.
    // Order respects foreign keys; on partial failure the user can retry.
    const sdb = scopedDb(userId);
    const userAssets = await sdb.asset.findMany({
      select: { id: true, ticker: true },
    });
    const assetIds = userAssets.map((a) => a.id);
    const tickers = userAssets.map((a) => a.ticker).filter(Boolean) as string[];

    // 1. Transactions (reference assets and importBatches)
    await sdb.transaction.deleteMany({});
    // 2. Holdings (reference assets)
    await sdb.holding.deleteMany({});
    // 3. Prices and PriceCache are global tables keyed by assetId/ticker (not
    //    userId), so they stay on the raw client, scoped to this user's assets.
    if (assetIds.length > 0) {
      await db.price.deleteMany({ where: { assetId: { in: assetIds } } });
    }
    if (tickers.length > 0) {
      await db.priceCache.deleteMany({ where: { ticker: { in: tickers } } });
    }
    // 4. Assets
    await sdb.asset.deleteMany({});
    // 5. Import batches (now safe since transactions are deleted)
    await sdb.importBatch.deleteMany({});
    // 6. Wallet movements (independent domain, no FKs)
    await sdb.cashMovement.deleteMany({});

    // Reset Gmail connection in settings (keyed by userId on the raw client)
    await db.settings.update({
      where: { userId },
      data: {
        gmailConnected: false,
        gmailRefreshToken: null,
        lastGmailImport: null,
      },
    });

    revalidatePath("/summary");
    revalidatePath("/wallet");
    revalidatePath("/investments");
    revalidatePath("/investments/transactions");
    revalidatePath("/investments/import");
    revalidatePath("/settings");

    return { success: true };
  } catch (error) {
    console.error("Failed to reset database:", error);
    return {
      success: false,
      error: clientErrorMessage(error, "Failed to reset database"),
      code: "OPERATION_FAILED",
    };
  }
}

export async function exportPortfolioData(): Promise<{
  success: boolean;
  data?: string;
  error?: string;
  code?: ErrorCode;
}> {
  try {
    const userId = await getUserId();

    // Fetch all user's data
    const sdb = scopedDb(userId);
    const [assets, transactions, cashMovements, properties, personalItems] = await Promise.all([
      sdb.asset.findMany({ orderBy: { name: "asc" } }),
      sdb.transaction.findMany({
        orderBy: { date: "desc" },
        include: { asset: { select: { name: true, isin: true } } },
      }),
      sdb.cashMovement.findMany({ orderBy: { date: "desc" } }),
      sdb.property.findMany({
        orderBy: { name: "asc" },
        include: {
          owners: true,
          valuations: { orderBy: { date: "asc" } },
          mortgage: {
            include: { partialAmortizations: { orderBy: { date: "asc" } } },
          },
        },
      }),
      sdb.personalItem.findMany({ select: { id: true, payload: true } }),
    ]);

    const exportData = {
      exportedAt: new Date().toISOString(),
      summary: {
        totalAssets: assets.length,
        totalTransactions: transactions.length,
        totalCashMovements: cashMovements.length,
        totalProperties: properties.length,
        totalPersonalItems: personalItems.length,
      },
      personalItems: personalItems.map((row) => backupItemSchema.parse(row)),
      assets: assets.map((a) => ({
        isin: a.isin,
        ticker: a.ticker,
        name: a.name,
        category: a.category,
        currency: a.currency,
        manualPricing: a.manualPricing || undefined,
      })),
      transactions: transactions.map((t) => ({
        date: t.date.toISOString().split("T")[0],
        asset: t.asset.name,
        isin: t.asset.isin,
        type: t.type,
        shares: Number(t.shares),
        pricePerShare: t.pricePerShare ? Number(t.pricePerShare) : null,
        totalAmount: Number(t.totalAmount),
        fees: t.fees ? Number(t.fees) : 0,
        // Kept so a Gmail import after a restore recognises these emails.
        gmailMessageId: t.gmailMessageId ?? undefined,
      })),
      cashMovements: cashMovements.map((m) => ({
        date: m.date.toISOString().split("T")[0],
        type: m.type,
        amount: Number(m.amount),
        note: m.note,
      })),
      properties: properties.map((p) => ({
        name: p.name,
        purchaseDate: p.purchaseDate.toISOString().split("T")[0],
        currency: p.currency,
        purchasePrice: Number(p.purchasePrice),
        vatRate: Number(p.vatRate),
        transferTaxRate: Number(p.transferTaxRate),
        purchaseCosts: Number(p.purchaseCosts),
        owners: p.owners.map((o) => ({
          name: o.name,
          sharePct: Number(o.sharePct),
          isSelf: o.isSelf,
        })),
        valuations: p.valuations.map((v) => ({
          date: v.date.toISOString().split("T")[0],
          value: Number(v.value),
          note: v.note,
        })),
        mortgage: p.mortgage
          ? {
              loanAmount: Number(p.mortgage.loanAmount),
              downPayment: Number(p.mortgage.downPayment),
              termMonths: p.mortgage.termMonths,
              annualInterestRate: Number(p.mortgage.annualInterestRate),
              type: p.mortgage.type,
              startDate: p.mortgage.startDate.toISOString().split("T")[0],
              initialInterestAmount:
                p.mortgage.initialInterestAmount != null
                  ? Number(p.mortgage.initialInterestAmount)
                  : null,
              initialInterestDate:
                p.mortgage.initialInterestDate
                  ? p.mortgage.initialInterestDate.toISOString().split("T")[0]
                  : null,
              partialAmortizations: p.mortgage.partialAmortizations.map((a) => ({
                date: a.date.toISOString().split("T")[0],
                amount: Number(a.amount),
                mode: a.mode,
              })),
            }
          : null,
      })),
    };

    return {
      success: true,
      data: JSON.stringify(exportData, null, 2),
    };
  } catch (error) {
    console.error("Failed to export data:", error);
    return {
      success: false,
      error: clientErrorMessage(error, "Failed to export data"),
      code: "OPERATION_FAILED",
    };
  }
}

// Zod schemas for import validation
const ImportAssetSchema = z.object({
  // Supports both standard ISINs and app-generated manual IDs like MANUAL-<uuid>.
  isin: z.string().min(1).max(100),
  ticker: z.string().max(20).nullable().optional(),
  name: z.string().min(1).max(200),
  category: z.enum(["FUND", "ETF", "STOCK", "PENSION"]).optional(),
  currency: z.string().length(3).optional(),
  manualPricing: z.boolean().optional(),
});

const ImportTransactionSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  asset: z.string().optional(),
  // Matches the asset import schema so manual assets can be restored from backups.
  isin: z.string().min(1).max(100),
  type: z.enum(["BUY", "SELL", "TRANSFER_IN", "TRANSFER_OUT", "DIVIDEND", "FEE"]),
  shares: z.number().finite(),
  pricePerShare: z.number().finite().nullable().optional(),
  totalAmount: z.number().finite(),
  fees: z.number().finite().min(0).optional(),
  gmailMessageId: z.string().min(1).max(200).nullable().optional(),
});

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD");

const ImportCashMovementSchema = z.object({
  date: dateOnly,
  type: z.enum(["DEPOSIT", "WITHDRAWAL"]),
  amount: z.number().finite().positive(),
  note: z.string().max(200).nullable().optional(),
});

const ImportPropertyOwnerSchema = z.object({
  name: z.string().min(1).max(200),
  sharePct: z.number().finite().min(0).max(100),
  isSelf: z.boolean().optional(),
});

const ImportPropertyValuationSchema = z.object({
  date: dateOnly,
  value: z.number().finite(),
  note: z.string().max(2000).nullable().optional(),
});

const ImportPartialAmortizationSchema = z.object({
  date: dateOnly,
  amount: z.number().finite(),
  mode: z.enum(["REDUCE_TERM", "REDUCE_INSTALLMENT"]).optional(),
});

const ImportMortgageSchema = z.object({
  loanAmount: z.number().finite(),
  downPayment: z.number().finite(),
  termMonths: z.number().int().positive(),
  annualInterestRate: z.number().finite(),
  type: z.enum(["FIXED", "VARIABLE"]).optional(),
  startDate: dateOnly,
  initialInterestAmount: z.number().finite().nullable().optional(),
  initialInterestDate: dateOnly.nullable().optional(),
  partialAmortizations: z.array(ImportPartialAmortizationSchema).max(1000).optional(),
});

const ImportPropertySchema = z.object({
  name: z.string().min(1).max(200),
  purchaseDate: dateOnly,
  currency: z.string().length(3).optional(),
  purchasePrice: z.number().finite().optional(),
  vatRate: z.number().finite().optional(),
  transferTaxRate: z.number().finite().optional(),
  purchaseCosts: z.number().finite().optional(),
  owners: z.array(ImportPropertyOwnerSchema).max(50).optional(),
  valuations: z.array(ImportPropertyValuationSchema).max(5000).optional(),
  mortgage: ImportMortgageSchema.nullable().optional(),
});

const ImportDataSchema = z.object({
  exportedAt: z.string().optional(),
  assets: z.array(ImportAssetSchema).max(5000),
  transactions: z.array(ImportTransactionSchema).max(50000),
  cashMovements: z.array(ImportCashMovementSchema).max(50000).optional(),
  personalItems: z.array(backupItemSchema).max(5000).optional(),
  properties: z.array(ImportPropertySchema).max(1000).optional(),
});

type ImportData = z.infer<typeof ImportDataSchema>;

/** Identity of a transaction for duplicate detection on import. */
function transactionKey(
  assetId: string,
  date: string,
  type: string,
  shares: number,
  totalAmount: number
): string {
  return `${assetId}|${date}|${type}|${shares.toFixed(8)}|${totalAmount.toFixed(4)}`;
}

export async function importPortfolioData(jsonData: string): Promise<{
  success: boolean;
  data?: {
    assetsImported: number;
    transactionsImported: number;
    assetsSkipped: number;
    transactionsSkipped: number;
    cashMovementsImported: number;
    cashMovementsSkipped: number;
    propertiesImported: number;
    propertiesSkipped: number;
    personalImported: number;
    personalSkipped: number;
  };
  error?: string;
  code?: ErrorCode;
}> {
  try {
    const userId = await getUserId();

    const limit = await consumeRateLimit("backupImport", userId);
    if (!limit.allowed) {
      return {
        success: false,
        error: new RateLimitError(limit.retryAfterSec).message,
        code: "RATE_LIMITED",
      };
    }

    // Parse JSON
    let raw: unknown;
    try {
      raw = JSON.parse(jsonData);
    } catch {
      return { success: false, error: "Invalid JSON format", code: "INVALID_JSON" };
    }

    // Validate structure with Zod
    const parseResult = ImportDataSchema.safeParse(raw);
    if (!parseResult.success) {
      const firstError = parseResult.error.issues[0];
      return {
        success: false,
        error: `Invalid import data: ${firstError.path.join(".")} — ${firstError.message}`,
      };
    }

    const data: ImportData = parseResult.data;

    let assetsImported = 0;
    let assetsSkipped = 0;
    let transactionsImported = 0;
    let transactionsSkipped = 0;
    let propertiesImported = 0;
    let propertiesSkipped = 0;
    let cashMovementsImported = 0;
    let cashMovementsSkipped = 0;

    // Map to track ISIN -> assetId for transaction creation
    const isinToAssetId = new Map<string, string>();
    const sdb = scopedDb(userId);

    // Get existing assets for this user
    const existingAssets = await sdb.asset.findMany({
      select: { id: true, isin: true },
    });
    for (const asset of existingAssets) {
      isinToAssetId.set(asset.isin, asset.id);
    }

    // Import assets (skip if ISIN already exists for this user)
    for (const asset of data.assets) {
      if (!asset.isin || !asset.name) {
        assetsSkipped++;
        continue;
      }

      if (isinToAssetId.has(asset.isin)) {
        assetsSkipped++;
        continue;
      }

      try {
        const created = await db.asset.create({
          data: {
            userId,
            isin: asset.isin,
            ticker: asset.ticker || null,
            name: asset.name,
            category: asset.category || "FUND",
            currency: asset.currency || "EUR",
            manualPricing: asset.manualPricing || false,
          },
        });
        isinToAssetId.set(asset.isin, created.id);
        assetsImported++;
      } catch (error) {
        console.error(`Failed to import asset ${asset.isin}:`, error);
        assetsSkipped++;
      }
    }

    // Import transactions, skipping ones already in the account: by Gmail
    // message id when the backup has one, otherwise by content. Content
    // matches are counted, so two identical rows in a backup restore as two.
    const existingTransactions = await sdb.transaction.findMany({
      select: {
        assetId: true,
        date: true,
        type: true,
        shares: true,
        totalAmount: true,
        gmailMessageId: true,
      },
    });
    const existingGmailIds = new Set<string>();
    const existingByContent = new Map<string, number>();
    for (const t of existingTransactions) {
      if (t.gmailMessageId) existingGmailIds.add(t.gmailMessageId);
      const key = transactionKey(
        t.assetId,
        t.date.toISOString().split("T")[0],
        t.type,
        Number(t.shares),
        Number(t.totalAmount)
      );
      existingByContent.set(key, (existingByContent.get(key) ?? 0) + 1);
    }

    for (const txn of data.transactions) {
      if (!txn.isin || !txn.date || !txn.type) {
        transactionsSkipped++;
        continue;
      }

      const assetId = isinToAssetId.get(txn.isin);
      if (!assetId) {
        console.warn(`Asset not found for ISIN ${txn.isin}, skipping transaction`);
        transactionsSkipped++;
        continue;
      }

      if (txn.gmailMessageId) {
        if (existingGmailIds.has(txn.gmailMessageId)) {
          transactionsSkipped++;
          continue;
        }
      } else {
        const key = transactionKey(assetId, txn.date, txn.type, txn.shares, txn.totalAmount);
        const remaining = existingByContent.get(key) ?? 0;
        if (remaining > 0) {
          existingByContent.set(key, remaining - 1);
          transactionsSkipped++;
          continue;
        }
      }

      try {
        await db.transaction.create({
          data: {
            userId,
            assetId,
            type: txn.type,
            date: new Date(txn.date),
            shares: txn.shares,
            pricePerShare: txn.pricePerShare ?? null,
            totalAmount: txn.totalAmount,
            fees: txn.fees ?? 0,
            gmailMessageId: txn.gmailMessageId ?? null,
          },
        });
        if (txn.gmailMessageId) existingGmailIds.add(txn.gmailMessageId);
        transactionsImported++;
      } catch (error) {
        console.error(`Failed to import transaction for ${txn.isin}:`, error);
        transactionsSkipped++;
      }
    }

    // Import wallet movements (skip exact duplicates by date + type + amount)
    if (data.cashMovements && data.cashMovements.length > 0) {
      const existingMovements = await sdb.cashMovement.findMany({
        select: { date: true, type: true, amount: true },
      });
      const movementKey = (date: string, type: string, amount: number) =>
        `${date}|${type}|${amount.toFixed(4)}`;
      const existingMovementKeys = new Set(
        existingMovements.map((m) =>
          movementKey(m.date.toISOString().split("T")[0], m.type, Number(m.amount))
        )
      );

      for (const movement of data.cashMovements) {
        if (existingMovementKeys.has(movementKey(movement.date, movement.type, movement.amount))) {
          cashMovementsSkipped++;
          continue;
        }
        try {
          await sdb.cashMovement.create({
            data: {
              userId,
              type: movement.type,
              date: new Date(movement.date),
              amount: movement.amount,
              note: movement.note ?? null,
            },
          });
          cashMovementsImported++;
        } catch (error) {
          console.error("Failed to import cash movement:", error);
          cashMovementsSkipped++;
        }
      }
    }

    // Import real estate properties (skip duplicates by name + purchase date)
    if (data.properties && data.properties.length > 0) {
      // Key existing properties by name + purchase date to avoid duplicates on re-import.
      const existingProperties = await sdb.property.findMany({
        select: { name: true, purchaseDate: true },
      });
      const propertyKey = (name: string, purchaseDate: Date) =>
        `${name}|${purchaseDate.toISOString().split("T")[0]}`;
      const existingPropertyKeys = new Set(
        existingProperties.map((p) => propertyKey(p.name, p.purchaseDate))
      );

      for (const property of data.properties) {
        if (existingPropertyKeys.has(propertyKey(property.name, new Date(property.purchaseDate)))) {
          propertiesSkipped++;
          continue;
        }

        try {
          const mortgage = property.mortgage;
          // Nested create (owners/valuations/mortgage/partials): scopedDb only
          // injects userId at the top level, so every level sets it explicitly
          // on the raw client.
          await db.property.create({
            data: {
              userId,
              name: property.name,
              purchaseDate: new Date(property.purchaseDate),
              currency: property.currency || "EUR",
              purchasePrice: property.purchasePrice ?? 0,
              vatRate: property.vatRate ?? 0.1,
              transferTaxRate: property.transferTaxRate ?? 0.015,
              purchaseCosts: property.purchaseCosts ?? 0,
              owners: property.owners
                ? {
                    create: property.owners.map((o) => ({
                      userId,
                      name: o.name,
                      sharePct: o.sharePct,
                      isSelf: o.isSelf ?? false,
                    })),
                  }
                : undefined,
              valuations: property.valuations
                ? {
                    create: property.valuations.map((v) => ({
                      userId,
                      date: new Date(v.date),
                      value: v.value,
                      note: v.note ?? null,
                    })),
                  }
                : undefined,
              mortgage: mortgage
                ? {
                    create: {
                      userId,
                      loanAmount: mortgage.loanAmount,
                      downPayment: mortgage.downPayment,
                      termMonths: mortgage.termMonths,
                      annualInterestRate: mortgage.annualInterestRate,
                      type: mortgage.type || "FIXED",
                      startDate: new Date(mortgage.startDate),
                      initialInterestAmount: mortgage.initialInterestAmount ?? null,
                      initialInterestDate: mortgage.initialInterestDate
                        ? new Date(mortgage.initialInterestDate)
                        : null,
                      partialAmortizations: mortgage.partialAmortizations
                        ? {
                            create: mortgage.partialAmortizations.map((a) => ({
                              userId,
                              date: new Date(a.date),
                              amount: a.amount,
                              mode: a.mode || "REDUCE_TERM",
                            })),
                          }
                        : undefined,
                    },
                  }
                : undefined,
            },
          });
          existingPropertyKeys.add(propertyKey(property.name, new Date(property.purchaseDate)));
          propertiesImported++;
        } catch (error) {
          console.error(`Failed to import property ${property.name}:`, error);
          propertiesSkipped++;
        }
      }
    }

    const personal = data.personalItems ?? [];
    const personalImported = personal.length
      ? (await sdb.personalItem.createMany({
          data: personal.map(({ id, payload }) => ({ userId, id, payload })),
          skipDuplicates: true,
        })).count
      : 0;
    revalidatePath("/personal", "layout");

    const { recalculateHoldings } = await import("@/services/holdings.service");
    await recalculateHoldings(userId);

    revalidatePath("/summary");
    revalidatePath("/wallet");
    revalidatePath("/investments");
    revalidatePath("/investments/transactions");
    revalidatePath("/real-estate");
    revalidatePath("/settings");

    return {
      success: true,
      data: {
        assetsImported,
        transactionsImported,
        assetsSkipped,
        transactionsSkipped,
        cashMovementsImported,
        cashMovementsSkipped,
        propertiesImported,
        propertiesSkipped,
        personalImported,
        personalSkipped: personal.length - personalImported,
      },
    };
  } catch (error) {
    console.error("Failed to import data:", error);
    return {
      success: false,
      error: clientErrorMessage(error, "Failed to import data"),
    };
  }
}
