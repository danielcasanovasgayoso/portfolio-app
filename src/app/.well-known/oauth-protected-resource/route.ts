import { NextResponse, type NextRequest } from "next/server";
import { protectedResourceMetadata } from "@/lib/mcp/oauth-metadata";

// RFC 9728 protected resource metadata for the MCP endpoint: tells OAuth MCP
// clients which authorization server issues tokens for it.
export function GET(request: NextRequest) {
  return NextResponse.json(protectedResourceMetadata(request.nextUrl.origin), {
    headers: { "Cache-Control": "public, max-age=3600" },
  });
}
