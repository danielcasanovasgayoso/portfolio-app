// Fixed-window rate limiting backed by Postgres.
//
// The counters live in the "RateLimit" table rather than in memory because
// the app runs on serverless instances: an in-memory counter would reset with
// every cold start and never see requests served by other instances.
//
// Each check is one atomic upsert: it opens a new window when the stored one
// has expired, otherwise increments it, and returns the resulting count.
// Requests over the limit still count, so retrying in a loop does not help.

import { db } from "@/lib/db";

export interface RateLimitRule {
  /** Requests allowed per window. */
  limit: number;
  /** Window length in seconds. */
  windowSec: number;
}

export const RATE_LIMITS = {
  /** MCP endpoint, per user. */
  mcp: { limit: 120, windowSec: 60 },
  /**
   * Full price refresh (web stream or MCP), per user. Each one calls the
   * price provider for every holding, on the server's API quota.
   */
  priceRefresh: { limit: 10, windowSec: 10 * 60 },
  /** Single-asset price refresh, per user. */
  assetPriceRefresh: { limit: 60, windowSec: 10 * 60 },
  /** Backup restore (JSON import), per user. */
  backupImport: { limit: 5, windowSec: 60 * 60 },
} satisfies Record<string, RateLimitRule>;

export type RateLimitName = keyof typeof RATE_LIMITS;

export interface RateLimitResult {
  allowed: boolean;
  /** Seconds until the current window resets; 0 when allowed. */
  retryAfterSec: number;
}

/** Thrown by `enforceRateLimit` when a limit is exceeded. */
export class RateLimitError extends Error {
  constructor(public readonly retryAfterSec: number) {
    super(`Too many requests. Try again in ${formatWait(retryAfterSec)}.`);
    this.name = "RateLimitError";
  }
}

/** "45 seconds" / "3 minutes", for messages shown to people and models. */
export function formatWait(seconds: number): string {
  if (seconds < 60) return `${seconds} second${seconds === 1 ? "" : "s"}`;
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} minute${minutes === 1 ? "" : "s"}`;
}

/** Decides from the counter row returned by the upsert. Exported for tests. */
export function evaluateWindow(
  row: { count: number; resetsAt: Date },
  limit: number,
  now: Date
): RateLimitResult {
  if (row.count <= limit) return { allowed: true, retryAfterSec: 0 };
  const retryAfterSec = Math.max(1, Math.ceil((row.resetsAt.getTime() - now.getTime()) / 1000));
  return { allowed: false, retryAfterSec };
}

/**
 * Counts one request against rule `name` for `subject` (normally a user id)
 * and says whether it is within the limit.
 *
 * Fails open: if the database call fails the request is allowed and the
 * error logged, so a limiter fault cannot take the app down with it.
 */
export async function consumeRateLimit(
  name: RateLimitName,
  subject: string
): Promise<RateLimitResult> {
  const { limit, windowSec } = RATE_LIMITS[name];
  const key = `${name}:${subject}`;

  try {
    const rows = await db.$queryRaw<{ count: number; resetsAt: Date }[]>`
      INSERT INTO "RateLimit" ("key", "windowStart", "count")
      VALUES (${key}, now(), 1)
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE
          WHEN "RateLimit"."windowStart" <= now() - ${windowSec}::int * interval '1 second'
          THEN 1 ELSE "RateLimit"."count" + 1 END,
        "windowStart" = CASE
          WHEN "RateLimit"."windowStart" <= now() - ${windowSec}::int * interval '1 second'
          THEN now() ELSE "RateLimit"."windowStart" END
      RETURNING "count", "windowStart" + ${windowSec}::int * interval '1 second' AS "resetsAt"`;

    const row = rows[0];
    if (!row) return { allowed: true, retryAfterSec: 0 };
    return evaluateWindow({ count: Number(row.count), resetsAt: new Date(row.resetsAt) }, limit, new Date());
  } catch (error) {
    console.error(`[rate-limit] ${name} check failed:`, error);
    return { allowed: true, retryAfterSec: 0 };
  }
}

/** Like `consumeRateLimit`, but throws `RateLimitError` over the limit. */
export async function enforceRateLimit(name: RateLimitName, subject: string): Promise<void> {
  const result = await consumeRateLimit(name, subject);
  if (!result.allowed) throw new RateLimitError(result.retryAfterSec);
}
