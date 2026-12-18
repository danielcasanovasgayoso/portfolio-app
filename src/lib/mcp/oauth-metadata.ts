// OAuth discovery for the MCP endpoint (RFC 9728 protected resource
// metadata). The authorization server is Supabase Auth's OAuth 2.1 server,
// which must be enabled for the project (see docs/mcp.md).

export const MCP_PATH = "/api/mcp";
export const PROTECTED_RESOURCE_METADATA_PATH = "/.well-known/oauth-protected-resource";

export function mcpResourceUrl(origin: string): string {
  return `${origin}${MCP_PATH}`;
}

/** Path-specific metadata URL, the first one RFC 9728 clients look up. */
export function protectedResourceMetadataUrl(origin: string): string {
  return `${origin}${PROTECTED_RESOURCE_METADATA_PATH}${MCP_PATH}`;
}

export function supabaseAuthServerUrl(): string {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL!.replace(/\/+$/, "")}/auth/v1`;
}

export function protectedResourceMetadata(origin: string) {
  return {
    resource: mcpResourceUrl(origin),
    authorization_servers: [supabaseAuthServerUrl()],
    bearer_methods_supported: ["header"],
    resource_name: "Portfolio Tracker",
  };
}
