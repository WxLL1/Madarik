const CACHE_NAME = "madarik-pwa-v1";
const OFFLINE_URL = "/offline";

const PRECACHE_URLS = [
  OFFLINE_URL,
  "/manifest.webmanifest",
  "/icons/icon-192x192.png",
  "/icons/icon-512x512.png",
  "/apple-icon.png",
  "/favicon.ico",
];

const BRAND_ASSET_PATHS = new Set([
  "/manifest.webmanifest",
  "/favicon.ico",
  "/icon.png",
  "/apple-icon.png",
  "/opengraph-image.png",
]);

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await Promise.allSettled(
        PRECACHE_URLS.map(async (url) => {
          const response = await fetch(new Request(url, { cache: "reload" }));
          if (response.ok) {
            await cache.put(url, response);
          }
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)),
      );
      if (self.registration.navigationPreload) {
        try {
          await self.registration.navigationPreload.enable();
        } catch {
          // Ignore browsers where navigationPreload enable fails.
        }
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

async function handleNavigationRequest(event) {
  try {
    const preload = await event.preloadResponse;
    if (preload) {
      return preload;
    }
    return await fetch(event.request);
  } catch {
    const cache = await caches.open(CACHE_NAME);
    const cachedOffline = await cache.match(OFFLINE_URL);
    if (cachedOffline) {
      return cachedOffline;
    }
    return new Response(
      '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>غير متصل بالإنترنت | مدارك</title><body style="font-family:system-ui,sans-serif;background:#fbfaf6;color:#27293b;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center"><div><h1 style="font-size:1.5rem;margin:0 0 12px">لا يوجد اتصال بالإنترنت</h1><p style="margin:0 0 20px;line-height:1.6">تحقّق من اتصالك بالشبكة ثم أعد المحاولة.</p><button onclick="location.reload()" style="padding:12px 24px;border-radius:10px;border:0;background:#3e4783;color:#fbfaf6;font-size:1rem;cursor:pointer">إعادة المحاولة</button></div></body></html>',
      {
        status: 503,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      },
    );
  }
}

async function cacheFirstStatic(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) {
    return cached;
  }
  const response = await fetch(request);
  if (response.ok && response.type === "basic") {
    await cache.put(request, response.clone());
  }
  return response;
}

async function staleWhileRevalidateAsset(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  const networkPromise = fetch(request)
    .then(async (response) => {
      if (response.ok && response.type === "basic") {
        await cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => undefined);

  if (cached) {
    return cached;
  }
  const fresh = await networkPromise;
  return fresh || Response.error();
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  // Never cache API endpoints (auth sessions, /api/me, /api/daily, games) or RSC payloads.
  if (
    url.pathname.startsWith("/api/") ||
    request.headers.get("RSC") === "1" ||
    url.searchParams.has("_rsc")
  ) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(handleNavigationRequest(event));
    return;
  }

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirstStatic(request));
    return;
  }

  if (BRAND_ASSET_PATHS.has(url.pathname) || url.pathname.startsWith("/icons/")) {
    event.respondWith(staleWhileRevalidateAsset(request));
  }
});
