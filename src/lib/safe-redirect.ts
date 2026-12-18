// Validation for post-login redirect targets taken from query strings and
// cookies: only same-origin paths are allowed.

/** Cookie that carries the post-login target across the Google OAuth round trip. */
export const AUTH_NEXT_COOKIE = "auth-next";

/**
 * Placeholder origin to resolve `next` against. Any origin works: a value that
 * resolves to a different one would leave the app wherever it is served.
 */
const PLACEHOLDER_ORIGIN = "http://same-origin.invalid";

/**
 * Control characters and backslashes. Browsers drop tabs and line breaks
 * from URLs and read "\" as "/", so "/\t/evil.com" or "/\\evil.com" pass a
 * prefix check yet navigate to evil.com.
 */
const UNSAFE_URL_CHARS = /[\u0000-\u001f\u007f\\]/;

/**
 * Returns `next` as a same-origin path ("/settings?x=1"), otherwise
 * `fallback`. The value is parsed the way a browser parses it, so anything
 * that would resolve to another origin (absolute, protocol-relative or
 * obfuscated URLs) is rejected, and the path is returned in the browser's
 * normalized form.
 */
export function safeNextPath(next: string | null | undefined, fallback: string): string {
  if (!next || !next.startsWith("/") || UNSAFE_URL_CHARS.test(next)) {
    return fallback;
  }

  let url: URL;
  try {
    url = new URL(next, PLACEHOLDER_ORIGIN);
  } catch {
    return fallback;
  }
  if (url.origin !== PLACEHOLDER_ORIGIN) {
    return fallback;
  }

  return `${url.pathname}${url.search}${url.hash}`;
}
