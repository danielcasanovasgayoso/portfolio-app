// Clears what the service worker may have stored of the signed-in user's
// pages. Service worker versions before 2026-12-19a cached rendered pages
// (with financial data) in "portfolio-app-*" caches; current versions cache
// only static assets and the offline shell, which stay.

const USER_DATA_CACHE_PREFIX = "portfolio-app-";

export async function clearCachedUserData(): Promise<void> {
  if (typeof window === "undefined" || !("caches" in window)) return;
  try {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => key.startsWith(USER_DATA_CACHE_PREFIX))
        .map((key) => caches.delete(key))
    );
  } catch (error) {
    // Cache Storage can be unavailable (private mode, storage errors).
    console.error("Failed to clear cached pages:", error);
  }
}
