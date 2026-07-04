/* Ostef AI — service worker (app-shell caching) */
const CACHE = "ostef-v1";
const SHELL = [
  "/",
  "/index.html",
  "/styles.css",
  "/app.js",
  "/manifest.webmanifest",
  "/icons/icon-512.png",
];

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL).catch(() => {})));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);

  // API + media always go to the network (real generation, never cached)
  if (u.pathname.startsWith("/api") || u.pathname.startsWith("/media")) return;

  // Navigation: network-first, fall back to cached shell (offline launch)
  if (e.request.mode === "navigate") {
    e.respondWith(fetch(e.request).catch(() => caches.match("/index.html")));
    return;
  }

  // Static assets: cache-first, then cache the fresh copy
  e.respondWith(
    caches.match(e.request).then(
      (cached) =>
        cached ||
        fetch(e.request)
          .then((resp) => {
            try {
              const cp = resp.clone();
              caches.open(CACHE).then((c) => c.put(e.request, cp));
            } catch {}
            return resp;
          })
          .catch(() => cached)
    )
  );
});
