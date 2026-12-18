// Bump this on each deploy to clear stale caches
const CACHE_VERSION = "2026-12-19b";
// Content-hashed Next.js assets: no user data.
const STATIC_CACHE = `portfolio-static-${CACHE_VERSION}`;
// App shell needed offline (offline page, manifest, icon): no user data.
const SHELL_CACHE = `portfolio-shell-${CACHE_VERSION}`;
// Network-first copies of icons and the manifest. Versions before
// 2026-12-19a also stored rendered pages here; the app clears every
// "portfolio-app-*" cache on logout (src/lib/sw-cache.ts).
const APP_CACHE = `portfolio-app-${CACHE_VERSION}`;
const CURRENT_CACHES = [STATIC_CACHE, SHELL_CACHE, APP_CACHE];

const PRECACHE_URLS = [
  "/offline.html",
  "/offline.js",
  "/manifest.json",
  "/icons/icon-192x192-v4.png",
];

// Install: precache critical app shell assets
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

// Activate: clean up all old versioned caches
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !CURRENT_CACHES.includes(key))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Fetch: route requests to appropriate strategy
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Only handle same-origin requests
  if (url.origin !== self.location.origin) return;

  // Skip: API routes, auth routes, SSE streams — always network
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/auth/")
  ) {
    return;
  }

  // Cache-first for immutable Next.js static assets (content-hashed filenames)
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
    return;
  }

  // Cache-first for Next.js image optimization
  if (url.pathname.startsWith("/_next/image/")) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
    return;
  }

  // Network-first for icons and manifest — ensures icon updates propagate
  // immediately after deploys; falls back to cache if offline
  if (
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.json"
  ) {
    event.respondWith(networkFirstWithCache(request, APP_CACHE));
    return;
  }

  // Navigation (HTML pages): network only, with an offline fallback. Pages
  // are never cached: they carry the signed-in user's financial data, which
  // must not stay on the device after logout.
  if (request.mode === "navigate") {
    event.respondWith(networkOnlyNavigation(request));
    return;
  }
});

async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    return new Response("Offline", { status: 503 });
  }
}

async function networkFirstWithCache(request, cacheName) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    return cached || new Response("Offline", { status: 503 });
  }
}

async function networkOnlyNavigation(request) {
  try {
    return await fetch(request);
  } catch {
    const offlinePage = await caches.match("/offline.html");
    return (
      offlinePage ||
      new Response("Offline", {
        status: 503,
        headers: { "Content-Type": "text/html" },
      })
    );
  }
}

// Accept skip-waiting messages from the client
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});
