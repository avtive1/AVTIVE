/**
 * Avtive Offline Service Worker (strict security-first strategy)
 *
 * - NEVER caches authenticated API responses (/api/*).
 * - NEVER caches protected workspace pages (/dashboard, /profile, /workspaces, etc.).
 * - Caches static assets (/_next/static/*, fonts, images, favicon, manifest).
 * - Caches visited PUBLIC digital card pages (/p/[slug]) so recipients can reopen
 *   them offline and queue leads into IndexedDB for automatic sync on reconnect.
 * - Falls back to /offline.html honestly for uncached first-time offline visits.
 */

const STATIC_CACHE = "avtive-static-v3";
const PUBLIC_CARD_CACHE = "avtive-public-cards-v3";

const PRECACHE_URLS = [
  "/offline-lead.html",
  "/offline.html",
  "/favicon.png",
  "/manifest.webmanifest",
];

const PROTECTED_PREFIXES = [
  "/api/",
  "/dashboard",
  "/profile",
  "/workspaces",
  "/settings",
  "/admin",
  "/contacts",
  "/leads",
  "/onboarding",
  "/account",
  "/verification",
  "/exports",
  "/recommendations",
  "/sharing",
  "/auth",
  "/login",
  "/signup",
  "/register",
];

function isProtectedPath(pathname) {
  return PROTECTED_PREFIXES.some((prefix) =>
    prefix.endsWith("/")
      ? pathname.startsWith(prefix)
      : pathname === prefix || pathname.startsWith(prefix + "/")
  );
}

function isStaticAsset(pathname) {
  return (
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/images/") ||
    pathname.startsWith("/fonts/") ||
    pathname.startsWith("/launching/") ||
    pathname === "/favicon.png" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/offline.html" ||
    pathname === "/offline-lead.html"
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== STATIC_CACHE && k !== PUBLIC_CARD_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Only handle same-origin requests
  if (url.origin !== self.location.origin) return;

  const { pathname } = url;

  // Strictly bypass all API endpoints and protected authenticated routes
  if (pathname.startsWith("/api/") || (isProtectedPath(pathname) && !isStaticAsset(pathname))) {
    return;
  }

  // Static assets: cache-first with network fallback & background cache fill
  if (isStaticAsset(pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === "basic") {
              const copy = response.clone();
              caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached || new Response("", { status: 504 }));
      })
    );
    return;
  }

  // Public digital business cards (/p/[slug]): network-first, cache for offline reopen
  if (pathname.startsWith("/p/")) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === "basic" && !response.redirected) {
            const copy = response.clone();
            caches.open(PUBLIC_CARD_CACHE).then((cache) => {
              // Cache both full URL (with ?src=qr) and base pathname so offline reopen hits cleanly
              cache.put(request, copy.clone());
              cache.put(url.origin + pathname, copy);
            });
          }
          return response;
        })
        .catch(async () => {
          const exact = await caches.match(request);
          if (exact) return exact;
          const byPath = await caches.match(url.origin + pathname);
          if (byPath) return byPath;
          // Serve self-contained offline HTML lead capture form preserving /p/{slug}?src=qr URL
          const offlineLeadForm = await caches.match("/offline-lead.html");
          if (offlineLeadForm) return offlineLeadForm;
          const offlinePage = await caches.match("/offline.html");
          return offlinePage || new Response("Offline", { status: 503 });
        })
    );
    return;
  }

  // Other navigations: network-first with honest offline fallback page
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        const offlinePage = await caches.match("/offline.html");
        return offlinePage || new Response("Offline", { status: 503 });
      })
    );
  }
});
