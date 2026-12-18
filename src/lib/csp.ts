// Content Security Policy with a per-request nonce.
//
// Scripts run only if they carry the nonce of the response (Next.js adds it
// to its own scripts when it finds it in the request's CSP header, and the
// root layout adds it to the theme script) or were loaded by such a script
// ('strict-dynamic'). No inline script without the nonce can run, which is
// what 'unsafe-inline' allowed before.
//
// Styles keep 'unsafe-inline': React style attributes cannot carry a nonce.

/** Request header the root layout reads the nonce from. */
export const NONCE_HEADER = "x-nonce";

export function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

export function buildContentSecurityPolicy(
  nonce: string,
  options: { dev?: boolean; supabaseUrl?: string } = {}
): string {
  const dev = options.dev ?? process.env.NODE_ENV !== "production";
  const supabaseUrl = options.supabaseUrl ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

  return [
    "default-src 'self'",
    // React's development build needs eval for its debugging tools.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${supabaseUrl ? ` ${supabaseUrl}` : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}
