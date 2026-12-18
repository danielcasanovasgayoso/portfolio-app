import { NextRequest, NextResponse } from "next/server";
import { refreshAllPrices } from "@/services/price.service";
import { db } from "@/lib/db";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";

/**
 * Vercel Cron Job endpoint for updating prices
 * Schedule: 30 7 * * * (daily at 07:30 UTC), set in vercel.json
 *
 * Protected by CRON_SECRET to prevent unauthorized access.
 * Updates prices for ALL users with active holdings.
 */
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  // Fail closed: if CRON_SECRET is not configured, deny all requests
  // to prevent the endpoint from being publicly accessible.
  if (!isAuthorizedCronRequest(authHeader, cronSecret)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const usersWithHoldings = await db.holding.findMany({
      select: { userId: true },
      distinct: ["userId"],
    });

    const userIds = usersWithHoldings.map((h) => h.userId);

    // Process users concurrently (3 at a time) to maximize throughput
    // within the 60s Vercel function limit
    const CONCURRENCY = 3;
    const results: Array<{
      userId: string;
      success: boolean;
      updated: number;
      fromCache: number;
      errors: string[];
    }> = [];

    for (let i = 0; i < userIds.length; i += CONCURRENCY) {
      const batch = userIds.slice(i, i + CONCURRENCY);
      const batchResults = await Promise.allSettled(
        batch.map(async (userId) => {
          const result = await refreshAllPrices(userId);
          return {
            userId,
            success: result.success,
            updated: result.updated,
            fromCache: result.fromCache,
            errors: result.errors,
          };
        })
      );

      for (let j = 0; j < batchResults.length; j++) {
        const result = batchResults[j];
        if (result.status === "fulfilled") {
          results.push(result.value);
        } else {
          results.push({
            userId: batch[j],
            success: false,
            updated: 0,
            fromCache: 0,
            errors: [result.reason instanceof Error ? result.reason.message : "Unknown error"],
          });
        }
      }
    }

    const totalUpdated = results.reduce((sum, r) => sum + r.updated, 0);
    const totalCached = results.reduce((sum, r) => sum + r.fromCache, 0);
    const totalErrors = results.reduce((sum, r) => sum + r.errors.length, 0);

    return NextResponse.json({
      success: totalErrors === 0,
      users: userIds.length,
      totalUpdated,
      totalCached,
      totalErrors,
      results,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  return GET(request);
}
