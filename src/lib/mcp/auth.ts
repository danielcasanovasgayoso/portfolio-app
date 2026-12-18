// Authentication for the MCP endpoint.
//
// Two kinds of bearer token are accepted:
//   - personal access tokens (`pmcp_…`) created in Settings, for clients that
//     can send a header (Claude Code, Claude Desktop config, scripts);
//   - Supabase access tokens, which Supabase Auth's OAuth 2.1 server issues to
//     MCP clients that sign in through OAuth (claude.ai custom connectors).

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { db } from "@/lib/db";
import { hashApiToken, isApiToken } from "./tokens";

export interface McpPrincipal {
  userId: string;
  email: string | null;
  /** How the request authenticated: a personal token or an OAuth token. */
  via: "token" | "oauth";
  /** Personal token id, or the OAuth client id when the token names one. */
  clientId: string;
}

/** Only refresh `lastUsedAt` when it is older than this, to spare writes. */
const LAST_USED_RESOLUTION_MS = 60_000;

export function parseBearerToken(header: string | null): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(\S+)\s*$/i.exec(header);
  return match ? match[1] : null;
}

async function verifyPersonalToken(token: string): Promise<McpPrincipal | null> {
  const row = await db.apiToken.findUnique({
    where: { tokenHash: hashApiToken(token) },
    select: { id: true, userId: true, lastUsedAt: true },
  });
  if (!row) return null;

  const now = new Date();
  if (!row.lastUsedAt || now.getTime() - row.lastUsedAt.getTime() > LAST_USED_RESOLUTION_MS) {
    try {
      await db.apiToken.updateMany({ where: { id: row.id }, data: { lastUsedAt: now } });
    } catch (error) {
      console.error("[mcp] Failed to record token use:", error);
    }
  }

  return { userId: row.userId, email: null, via: "token", clientId: row.id };
}

let supabase: SupabaseClient | null = null;

function supabaseAuthClient(): SupabaseClient {
  if (!supabase) {
    supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      }
    );
  }
  return supabase;
}

async function verifySupabaseToken(token: string): Promise<McpPrincipal | null> {
  const { data, error } = await supabaseAuthClient().auth.getClaims(token);
  if (error || !data) return null;

  const claims = data.claims;
  // Reject anon/service keys and anything else that is not a signed-in user.
  if (!claims.sub || claims.role !== "authenticated") return null;

  return {
    userId: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    via: "oauth",
    clientId: typeof claims.client_id === "string" ? claims.client_id : "supabase",
  };
}

/**
 * Resolves the user behind a request's `Authorization: Bearer …` header, or
 * null when the header is missing or the token is not valid.
 */
export async function authenticateMcpRequest(
  request: Request
): Promise<McpPrincipal | null> {
  const token = parseBearerToken(request.headers.get("authorization"));
  if (!token) return null;

  try {
    return isApiToken(token)
      ? await verifyPersonalToken(token)
      : await verifySupabaseToken(token);
  } catch (error) {
    console.error("[mcp] Token verification failed:", error);
    return null;
  }
}
