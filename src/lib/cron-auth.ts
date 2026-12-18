// Authentication of the Vercel Cron request (Authorization: Bearer CRON_SECRET).

import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Compares the Authorization header with the expected bearer secret in
 * constant time. Both sides are hashed first so the comparison does not
 * depend on, or reveal, the secret's length.
 */
export function isAuthorizedCronRequest(
  authHeader: string | null,
  cronSecret: string | undefined
): boolean {
  if (!cronSecret || !authHeader) return false;
  const digest = (value: string) => createHash("sha256").update(value, "utf8").digest();
  return timingSafeEqual(digest(authHeader), digest(`Bearer ${cronSecret}`));
}
