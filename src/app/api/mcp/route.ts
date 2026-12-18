// MCP endpoint (Streamable HTTP). Lets MCP clients such as Claude query the
// user's portfolio and act on it. Every request must carry a bearer token:
// a personal access token from Settings, or an OAuth token from Supabase Auth.

import { createMcpHandler, type AuthInfo } from "@modelcontextprotocol/server";
import { NextResponse, type NextRequest } from "next/server";
import { authenticateMcpRequest, type McpPrincipal } from "@/lib/mcp/auth";
import { createPortfolioMcpServer } from "@/lib/mcp/server";
import { protectedResourceMetadataUrl } from "@/lib/mcp/oauth-metadata";
import { consumeRateLimit, formatWait } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const handler = createMcpHandler(
  ({ authInfo }) => {
    const principal = authInfo?.extra?.principal as McpPrincipal | undefined;
    if (!principal) throw new Error("MCP request reached the server without a user");
    return createPortfolioMcpServer({ id: principal.userId, email: principal.email ?? "" });
  },
  { onerror: (error) => console.error("[mcp]", error) }
);

function unauthorized(request: NextRequest, hadToken: boolean): NextResponse {
  const challenge = [
    `Bearer resource_metadata="${protectedResourceMetadataUrl(request.nextUrl.origin)}"`,
    ...(hadToken ? ['error="invalid_token"', 'error_description="The access token is not valid"'] : []),
  ].join(", ");

  return NextResponse.json(
    {
      error: hadToken ? "invalid_token" : "unauthorized",
      error_description: hadToken
        ? "The access token is not valid"
        : "Send an Authorization: Bearer header with a token from Settings or an OAuth access token",
    },
    { status: 401, headers: { "WWW-Authenticate": challenge } }
  );
}

function tooManyRequests(retryAfterSec: number): NextResponse {
  return NextResponse.json(
    {
      jsonrpc: "2.0",
      id: null,
      error: {
        code: -32000,
        message: `Rate limit exceeded. Try again in ${formatWait(retryAfterSec)}.`,
      },
    },
    { status: 429, headers: { "Retry-After": String(retryAfterSec) } }
  );
}

async function handle(request: NextRequest): Promise<Response> {
  const principal = await authenticateMcpRequest(request);
  if (!principal) {
    return unauthorized(request, request.headers.has("authorization"));
  }

  const limit = await consumeRateLimit("mcp", principal.userId);
  if (!limit.allowed) return tooManyRequests(limit.retryAfterSec);

  const authInfo: AuthInfo = {
    token: "[redacted]",
    clientId: principal.clientId,
    scopes: [],
    extra: { principal },
  };
  return handler.fetch(request, { authInfo });
}

export { handle as GET, handle as POST, handle as DELETE };
