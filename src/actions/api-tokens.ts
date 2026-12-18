"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { scopedDb } from "@/lib/scoped-db";
import { getUserId } from "@/lib/auth";
import type { ActionResult } from "@/lib/action-utils";
import {
  apiTokenDisplayPrefix,
  generateApiToken,
  hashApiToken,
} from "@/lib/mcp/tokens";

const MAX_TOKENS_PER_USER = 20;

const TokenNameSchema = z.string().trim().min(1).max(60);

export interface ApiTokenSummary {
  id: string;
  name: string;
  tokenPrefix: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export async function listApiTokens(): Promise<ApiTokenSummary[]> {
  const userId = await getUserId();
  const tokens = await scopedDb(userId).apiToken.findMany({
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, tokenPrefix: true, createdAt: true, lastUsedAt: true },
  });
  return tokens.map((t) => ({
    id: t.id,
    name: t.name,
    tokenPrefix: t.tokenPrefix,
    createdAt: t.createdAt.toISOString(),
    lastUsedAt: t.lastUsedAt?.toISOString() ?? null,
  }));
}

/**
 * Creates a personal access token for the MCP endpoint. The plaintext token
 * is returned only here; afterwards only its hash exists.
 */
export async function createApiToken(
  name: string
): Promise<ActionResult<{ token: ApiTokenSummary; secret: string }>> {
  try {
    const userId = await getUserId();
    const validName = TokenNameSchema.parse(name);
    const sdb = scopedDb(userId);

    if ((await sdb.apiToken.count()) >= MAX_TOKENS_PER_USER) {
      return {
        success: false,
        error: `You can have at most ${MAX_TOKENS_PER_USER} tokens`,
        code: "VALIDATION_ERROR",
      };
    }

    const secret = generateApiToken();
    const created = await sdb.apiToken.create({
      data: {
        userId,
        name: validName,
        tokenHash: hashApiToken(secret),
        tokenPrefix: apiTokenDisplayPrefix(secret),
      },
    });

    revalidatePath("/settings");
    return {
      success: true,
      data: {
        secret,
        token: {
          id: created.id,
          name: created.name,
          tokenPrefix: created.tokenPrefix,
          createdAt: created.createdAt.toISOString(),
          lastUsedAt: null,
        },
      },
    };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { success: false, error: "Invalid token name", code: "VALIDATION_ERROR" };
    }
    console.error("Failed to create API token:", error);
    return { success: false, error: "Failed to create token", code: "OPERATION_FAILED" };
  }
}

export async function revokeApiToken(id: string): Promise<ActionResult<{ id: string }>> {
  try {
    const userId = await getUserId();
    const { count } = await scopedDb(userId).apiToken.deleteMany({ where: { id } });
    if (count === 0) {
      return { success: false, error: "Token not found", code: "NOT_FOUND" };
    }
    revalidatePath("/settings");
    return { success: true, data: { id } };
  } catch (error) {
    console.error("Failed to revoke API token:", error);
    return { success: false, error: "Failed to revoke token", code: "OPERATION_FAILED" };
  }
}
