// Personal access tokens for the MCP endpoint.
//
// A token is `pmcp_` followed by 32 random bytes in base64url. Only its
// SHA-256 hash is stored: the token carries 256 bits of entropy, so an
// unsalted fast hash is enough to make a leaked hash useless.

import { createHash, randomBytes } from "node:crypto";

export const API_TOKEN_PREFIX = "pmcp_";

/** Characters of the token kept in clear to tell tokens apart in the UI. */
const DISPLAY_PREFIX_LENGTH = API_TOKEN_PREFIX.length + 6;

export function generateApiToken(): string {
  return API_TOKEN_PREFIX + randomBytes(32).toString("base64url");
}

export function hashApiToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function isApiToken(token: string): boolean {
  return token.startsWith(API_TOKEN_PREFIX);
}

export function apiTokenDisplayPrefix(token: string): string {
  return token.slice(0, DISPLAY_PREFIX_LENGTH);
}
