export const SW_RUNTIME_CACHE_MAX_ENTRIES = 80;

export function sanitizeServiceWorkerBuildId(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9._-]/g, "");
  return cleaned.length > 0 ? cleaned.slice(0, 64) : "v1";
}

/**
 * Generates the Madarik service worker script with a per-build cache namespace
 * (`madarik-pwa-<buildId>`), precached `/offline` shell + its discovered CSS/JS
 * static chunks, LRU-bounded runtime static caching, `waitUntil`-guarded
 * background revalidation, and controlled update activation via `SKIP_WAITING`.
 */
export function buildServiceWorkerScript(rawBuildId: string): string {
  const buildId = sanitizeServiceWorkerBuildId(rawBuildId);
  const precacheName = `madarik-pwa-precache-${buildId}`;
  const staticCacheName = `madarik-pwa-${buildId}`;

  return `const BUILD_ID = ${JSON.stringify(buildId)};
const PRECACHE_NAME = ${JSON.stringify(precacheName)};
const CACHE_NAME = ${JSON.stringify(staticCacheName)};
const OFFLINE_URL = "/offline";
const MAX_STATIC_ENTRIES = ${SW_RUNTIME_CACHE_MAX_ENTRIES};

const PRECACHE_URLS = [
  OFFLINE_URL,
  "/manifest.webmanifest",
  "/icons/icon-192x192.png",
  "/icons/icon-512x512.png",
  "/icons/icon-maskable-512x512.png",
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

const OFFLINE_FALLBACK_HTML =
  '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>غير متصل بالإنترنت | مدارك</title><style>:root{color-scheme:light dark;--bg:#fbfaf6;--fg:#27293b;--card:#ffffff;--border:#e4e2da;--muted:#62657a;--primary:#3e4783;--primary-fg:#fbfaf6}@media(prefers-color-scheme:dark){:root{--bg:#151822;--fg:#f4f4f6;--card:#1c202e;--border:#2d3247;--muted:#a4a8be;--primary:#6d78c9;--primary-fg:#151822}}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:var(--bg);color:var(--fg);font-family:"IBM Plex Sans Arabic",system-ui,-apple-system,sans-serif;text-align:center}.card{width:100%;max-width:420px;background:var(--card);border:1px solid var(--border);border-radius:16px;padding:28px 24px;display:flex;flex-direction:column;align-items:center;gap:14px}.icon{width:56px;height:56px;border-radius:14px;background:rgba(62,71,131,0.12);color:var(--primary);display:grid;place-items:center}h1{margin:0;font-size:1.35rem;line-height:1.4}p{margin:0;font-size:.95rem;line-height:1.7;color:var(--muted)}.actions{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin-top:6px;width:100%}.btn{min-height:44px;min-width:136px;padding:10px 20px;border-radius:10px;font-size:.95rem;font-weight:600;font-family:inherit;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center}.btn-primary{border:0;background:var(--primary);color:var(--primary-fg)}.btn-outline{border:1px solid var(--border);background:transparent;color:var(--fg)}</style></head><body><main class="card"><div class="icon" aria-hidden="true"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h.01"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/><path d="M5 12.859a10 10 0 0 1 5.17-2.69"/><path d="M19 12.859a10 10 0 0 0-2.007-1.523"/><path d="M2 8.82a15 15 0 0 1 4.177-2.643"/><path d="M22 8.82a15 15 0 0 0-11.288-3.764"/><path d="m2 2 20 20"/></svg></div><h1>لا يوجد اتصال بالإنترنت</h1><p>تعذّر الاتصال بالشبكة حاليًا. تحقّق من اتصالك بالإنترنت ثم أعد المحاولة لمتابعة التحدّيات.</p><div class="actions"><form method="get"><button type="submit" class="btn btn-primary">إعادة المحاولة</button></form><a href="/" class="btn btn-outline">العودة للرئيسية</a></div></main></body></html>';

function extractOfflineStaticDependencies(text) {
  const matches = text.match(/\\/_next\\/static\\/[^"'\\s)]+\\.(?:css|js|woff2)/g);
  if (!matches) {
    return [];
  }
  return Array.from(new Set(matches));
}

async function trimStaticCache(cache) {
  const keys = await cache.keys();
  if (keys.length <= MAX_STATIC_ENTRIES) {
    return;
  }
  const excess = keys.length - MAX_STATIC_ENTRIES;
  await Promise.all(keys.slice(0, excess).map((key) => cache.delete(key)));
}

async function putStaticCacheLru(request, response) {
  const cache = await caches.open(CACHE_NAME);
  await cache.delete(request);
  await cache.put(request, response);
  await trimStaticCache(cache);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const precache = await caches.open(PRECACHE_NAME);
      const discoveredAssets = new Set();

      await Promise.allSettled(
        PRECACHE_URLS.map(async (url) => {
          const response = await fetch(new Request(url, { cache: "reload" }));
          if (!response.ok) {
            return;
          }
          if (url === OFFLINE_URL) {
            try {
              const html = await response.clone().text();
              for (const dep of extractOfflineStaticDependencies(html)) {
                discoveredAssets.add(dep);
              }
            } catch {
              // Ignore body parse errors; HTML precache still succeeds below.
            }
          }
          await precache.put(url, response);
        }),
      );

      if (discoveredAssets.size > 0) {
        const cssTexts = [];
        await Promise.allSettled(
          Array.from(discoveredAssets).map(async (assetUrl) => {
            const response = await fetch(new Request(assetUrl, { cache: "reload" }));
            if (!response.ok) {
              return;
            }
            if (assetUrl.endsWith(".css")) {
              try {
                cssTexts.push(await response.clone().text());
              } catch {
                // Ignore CSS inspection failures.
              }
            }
            await precache.put(assetUrl, response);
          }),
        );

        const fontAssets = new Set();
        for (const css of cssTexts) {
          for (const dep of extractOfflineStaticDependencies(css)) {
            if (!discoveredAssets.has(dep)) {
              fontAssets.add(dep);
            }
          }
        }
        if (fontAssets.size > 0) {
          await Promise.allSettled(
            Array.from(fontAssets).map(async (fontUrl) => {
              const response = await fetch(new Request(fontUrl, { cache: "reload" }));
              if (response.ok) {
                await precache.put(fontUrl, response);
              }
            }),
          );
        }
      }
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME && key !== PRECACHE_NAME)
          .map((key) => caches.delete(key)),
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
    const precache = await caches.open(PRECACHE_NAME);
    const cachedOffline = await precache.match(OFFLINE_URL);
    if (cachedOffline) {
      return cachedOffline;
    }
    return new Response(OFFLINE_FALLBACK_HTML, {
      status: 503,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }
}

async function cacheFirstStatic(event, request) {
  const precache = await caches.open(PRECACHE_NAME);
  const precached = await precache.match(request);
  if (precached) {
    return precached;
  }

  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) {
    event.waitUntil(putStaticCacheLru(request, cached.clone()).catch(() => undefined));
    return cached;
  }

  const response = await fetch(request);
  if (response.ok && response.type === "basic") {
    event.waitUntil(putStaticCacheLru(request, response.clone()).catch(() => undefined));
  }
  return response;
}

async function staleWhileRevalidateAsset(event, request) {
  const precache = await caches.open(PRECACHE_NAME);
  const precached = await precache.match(request);
  const cache = await caches.open(CACHE_NAME);
  const cached = precached || (await cache.match(request));

  const networkPromise = fetch(request)
    .then(async (response) => {
      if (response.ok && response.type === "basic") {
        await putStaticCacheLru(request, response.clone());
      }
      return response;
    })
    .catch(() => undefined);

  if (cached) {
    event.waitUntil(networkPromise);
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

  // Strict NetworkOnly policy for API endpoints (auth sessions, /api/me, /api/daily, games) and RSC payloads.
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
    event.respondWith(cacheFirstStatic(event, request));
    return;
  }

  if (BRAND_ASSET_PATHS.has(url.pathname) || url.pathname.startsWith("/icons/")) {
    event.respondWith(staleWhileRevalidateAsset(event, request));
  }
});

self.addEventListener("push", (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json() || {};
    } catch {
      try {
        const text = event.data.text();
        if (text) {
          payload = { body: text };
        }
      } catch {
        payload = {};
      }
    }
  }

  const title =
    typeof payload.title === "string" && payload.title.trim().length > 0
      ? payload.title.trim()
      : "مدارك";
  const body =
    typeof payload.body === "string" && payload.body.trim().length > 0
      ? payload.body.trim()
      : "لغز اليوم جاهز في مدارك.";
  const targetPath =
    typeof payload.url === "string" && payload.url.trim().length > 0
      ? payload.url.trim()
      : "/daily";
  const tag =
    typeof payload.tag === "string" && payload.tag.trim().length > 0
      ? payload.tag.trim()
      : "madarik-reminder";

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/icons/icon-192x192.png",
      badge: "/icons/icon-192x192.png",
      dir: "rtl",
      lang: "ar",
      tag,
      renotify: false,
      data: { url: targetPath },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const rawPath =
    event.notification.data && typeof event.notification.data.url === "string"
      ? event.notification.data.url
      : "/daily";
  let targetUrl = new URL("/daily", self.location.origin).href;
  try {
    const candidate = new URL(rawPath, self.location.origin);
    if (candidate.origin === self.location.origin) {
      targetUrl = candidate.href;
    }
  } catch {
    targetUrl = new URL("/daily", self.location.origin).href;
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.startsWith(self.location.origin) && "focus" in client) {
            return client.navigate(targetUrl).then((navigated) => {
              if (navigated && "focus" in navigated) {
                return navigated.focus();
              }
              return client.focus();
            });
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      }),
  );
});
`;
}
