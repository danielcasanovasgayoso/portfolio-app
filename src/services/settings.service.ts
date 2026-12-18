import { cache } from "react";
import { db } from "@/lib/db";
import { PRICE_CACHE } from "@/lib/constants";
import { decryptIfEncrypted, encrypt, isUpgradablePlaintext } from "@/lib/crypto";

// The Settings table is keyed by a `@unique userId`, so every operation here is
// already scoped to a single tenant by its unique selector. It therefore stays
// on the raw `db` client — `scopedDb` deliberately rejects findUnique/upsert/
// update (unique-selector ops) and would add nothing over the userId key here.

/**
 * Application settings with defaults
 */
export interface AppSettings {
  // API Key
  eodhdApiKey: string | null;

  // Price settings
  priceCacheDurationMin: number;
  priceUpdateEnabled: boolean;

  // Gmail settings
  gmailConnected: boolean;
  gmailRefreshToken: string | null;
  lastGmailImport: Date | null;

  // Display settings
  defaultCurrency: string;
  theme: string;
  locale: string;

  // Performance comparison: ISIN of one of the user's assets, or null for
  // the default index.
  benchmarkIsin: string | null;
}

/**
 * Default settings values
 */
const DEFAULT_SETTINGS: AppSettings = {
  eodhdApiKey: process.env.EODHD_API_KEY || null,
  priceCacheDurationMin: PRICE_CACHE.DEFAULT_DURATION_MIN,
  priceUpdateEnabled: true,
  gmailConnected: false,
  gmailRefreshToken: null,
  lastGmailImport: null,
  defaultCurrency: "EUR",
  theme: "system",
  locale: "es-ES",
  benchmarkIsin: null,
};

/**
 * Get application settings for a user.
 *
 * Wrapped in `React.cache()` for request-scoped deduplication — within a
 * single server render, repeated calls for the same userId share one DB hit.
 * Across requests or serverless invocations, each call hits Postgres fresh,
 * which avoids the cross-instance staleness that a process-wide cache would
 * introduce on Vercel.
 */
export const getSettings = cache(async (userId: string): Promise<AppSettings> => {
  const dbSettings = await db.settings.findUnique({
    where: { userId },
  });
  if (dbSettings) await encryptPlaintextSecrets(userId, dbSettings);

  return {
    ...DEFAULT_SETTINGS,
    ...(dbSettings && {
      eodhdApiKey: dbSettings.eodhdApiKey
        ? decryptIfEncrypted(dbSettings.eodhdApiKey)
        : null,
      priceCacheDurationMin: dbSettings.priceCacheDurationMin,
      priceUpdateEnabled: dbSettings.priceUpdateEnabled,
      gmailConnected: dbSettings.gmailConnected,
      gmailRefreshToken: dbSettings.gmailRefreshToken
        ? decryptIfEncrypted(dbSettings.gmailRefreshToken)
        : null,
      lastGmailImport: dbSettings.lastGmailImport,
      defaultCurrency: dbSettings.defaultCurrency,
      theme: dbSettings.theme,
      locale: dbSettings.locale,
      benchmarkIsin: dbSettings.benchmarkIsin,
    }),
  };
});

/**
 * Get Gmail settings for a user
 * Reads directly from the database instead of the in-memory cache so OAuth
 * callback updates are visible immediately on the import screen.
 */
export async function getGmailSettings(userId: string): Promise<{
  connected: boolean;
  refreshToken: string | null;
  lastImport: Date | null;
}> {
  const dbSettings = await db.settings.findUnique({
    where: { userId },
    select: {
      gmailConnected: true,
      gmailRefreshToken: true,
      lastGmailImport: true,
    },
  });
  if (dbSettings) await encryptPlaintextSecrets(userId, dbSettings);

  return {
    connected: dbSettings?.gmailConnected ?? DEFAULT_SETTINGS.gmailConnected,
    refreshToken: dbSettings?.gmailRefreshToken
      ? decryptIfEncrypted(dbSettings.gmailRefreshToken)
      : DEFAULT_SETTINGS.gmailRefreshToken,
    lastImport: dbSettings?.lastGmailImport ?? DEFAULT_SETTINGS.lastGmailImport,
  };
}

/**
 * Re-encrypts secrets that were stored in plaintext ("plain:" prefix, written
 * while ENCRYPTION_KEY was not configured) now that a key is available.
 * Best effort: a failure is logged and the plaintext value keeps working.
 */
export async function encryptPlaintextSecrets(
  userId: string,
  row: { eodhdApiKey?: string | null; gmailRefreshToken?: string | null }
): Promise<void> {
  try {
    const data: { eodhdApiKey?: string; gmailRefreshToken?: string } = {};
    if (isUpgradablePlaintext(row.eodhdApiKey)) {
      data.eodhdApiKey = encrypt(decryptIfEncrypted(row.eodhdApiKey));
    }
    if (isUpgradablePlaintext(row.gmailRefreshToken)) {
      data.gmailRefreshToken = encrypt(decryptIfEncrypted(row.gmailRefreshToken));
    }
    if (Object.keys(data).length === 0) return;

    await db.settings.updateMany({ where: { userId }, data });
  } catch (error) {
    console.error("Failed to encrypt plaintext secrets:", error);
  }
}
