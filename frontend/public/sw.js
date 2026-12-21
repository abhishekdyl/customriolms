// Riosmart LMS service worker — hand-written (no workbox/next-pwa
// dependency) since the caching needs here are simple and the app is
// mostly dynamic/auth-gated content that must NEVER be served stale:
//
//   - API calls (/api/...) are always network-only. Caching a learner's
//     course list, grades, or auth state would show stale or
//     wrong-account data after a re-login — worse than no PWA at all.
//   - Next's hashed static assets (/_next/static/...) are cache-first —
//     the hash in the filename means a cached copy is never stale; a
//     new deploy ships new filenames instead of mutating old ones.
//   - Navigations (clicking a link / typing a URL) are network-first,
//     so a logged-in user always gets the live page when online; only
//     offline do we fall back to a cached copy of that exact page, or
//     the generic /offline page as a last resort.
//   - Everything else (other same-origin GETs: icons, fonts, manifest)
//     is a plain cache-first with a background network fallback.
//
// Bump CACHE_VERSION on any change to this file's caching behavior —
// the install/activate handlers below use it to throw away the
// previous version's cache rather than accumulate forever.
const CACHE_VERSION = "v1";
const CACHE_NAME = `riosmart-${CACHE_VERSION}`;

const PRECACHE_URLS = [
  "/offline",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/manifest.webmanifest",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isApiRequest(url) {
  return url.pathname.startsWith("/api/");
}

function isNextStaticAsset(url) {
  return url.pathname.startsWith("/_next/static/");
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return; // never intercept POST/PATCH/DELETE etc.

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // third-party requests pass straight through
  if (isApiRequest(url)) return; // network-only, see file header

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(async () => (await caches.match(request)) || (await caches.match("/offline")))
    );
    return;
  }

  if (isNextStaticAsset(url)) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            return response;
          })
      )
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
