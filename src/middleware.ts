import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public assets (images, icons, etc.)
     * - the MCP endpoint, OAuth discovery documents and cron jobs, which
     *   authenticate with bearer tokens instead of the session cookie
     */
    "/((?!_next/static|_next/image|favicon.ico|icons|images|manifest.json|sw\\.js|offline\\.html|offline\\.js|api/mcp|api/cron/|\\.well-known/).*)",
  ],
};
