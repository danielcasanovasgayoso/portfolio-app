// Validation for post-login redirect targets taken from query strings and
// cookies: only same-origin paths are allowed.

/** Cookie that carries the post-login target across the Google OAuth round trip. */
export const AUTH_NEXT_COOKIE = "auth-next";

/**
 * Returns `next` when it is a same-origin path ("/settings?x=1"), otherwise
 * `fallback`. Rejects absolute and protocol-relative URLs ("//evil.com",
 * "/\\evil.com") so the value cannot redirect off-site.
 */
export function safeNextPath(next: string | null | undefined, fallback: string): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return fallback;
  }
  return next;
}
