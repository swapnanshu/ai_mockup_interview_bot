import {
  OFFLINE_URL,
  PRECACHE_OPTIONAL_URLS,
} from "@/lib/pwa/swPolicy";

const MAX_ASSET_CACHE_ENTRIES = 100;

export function sanitizeSwVersion(version: string): string {
  const trimmed = version.trim();
  if (!trimmed) return "dev";
  const sanitized = trimmed.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 64);
  return sanitized || "dev";
}

export function getSwCacheNames(version: string) {
  const safeVersion = sanitizeSwVersion(version);
  return {
    version: safeVersion,
    shellCache: `prep-shell-${safeVersion}`,
    assetsCache: `prep-assets-${safeVersion}`,
  };
}

/**
 * Builds the ES-standard Service Worker script stamped with the current build version.
 * Every deployment with a new commit/version produces a byte-different script so
 * browsers automatically discover and install the updated worker.
 */
export function buildServiceWorkerScript(version: string): string {
  const { version: safeVersion, shellCache, assetsCache } =
    getSwCacheNames(version);

  return `// Auto-generated Service Worker (version: ${safeVersion})
const CACHE_VERSION = ${JSON.stringify(safeVersion)};
const SHELL_CACHE = ${JSON.stringify(shellCache)};
const ASSETS_CACHE = ${JSON.stringify(assetsCache)};
const IS_DEV = CACHE_VERSION === "dev";
const MAX_ASSET_ENTRIES = ${MAX_ASSET_CACHE_ENTRIES};
const OFFLINE_URL = ${JSON.stringify(OFFLINE_URL)};
const PRECACHE_OPTIONAL_URLS = ${JSON.stringify(PRECACHE_OPTIONAL_URLS)};
const PRECACHE_SET = new Set([OFFLINE_URL, ...PRECACHE_OPTIONAL_URLS]);

function shouldBypassRequest(request, url) {
  if (request.method.toUpperCase() !== "GET") {
    return true;
  }

  if (url.origin !== self.location.origin) {
    return true;
  }

  const pathname = url.pathname;
  if (
    pathname === "/api" ||
    pathname.startsWith("/api/") ||
    pathname === "/sw.js"
  ) {
    return true;
  }

  if (
    pathname === "/_next/webpack-hmr" ||
    pathname.startsWith("/_next/webpack-hmr/") ||
    url.searchParams.has("_rsc") ||
    request.headers.get("rsc") === "1"
  ) {
    return true;
  }

  return false;
}

function isImmutableStaticAsset(pathname) {
  return pathname.startsWith("/_next/static/");
}

function isLocalPublicAsset(pathname) {
  if (pathname.startsWith("/icons/")) {
    return true;
  }

  if (pathname.startsWith("/_next/") || pathname.startsWith("/api/")) {
    return false;
  }

  return /\\.(?:svg|png|webp|ico)$/i.test(pathname);
}

function isCacheableResponse(response) {
  return Boolean(response && response.ok && response.type === "basic");
}

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  const excess = keys.length - maxEntries;
  await Promise.all(keys.slice(0, excess).map((key) => cache.delete(key)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);

      // Ensure the offline fallback page is cached reliably
      const offlineResponse = await fetch(
        new Request(OFFLINE_URL, { cache: "reload" })
      );
      if (offlineResponse.ok) {
        await cache.put(OFFLINE_URL, offlineResponse.clone());
      }

      // Precache non-critical shell assets without failing install if one misses
      await Promise.allSettled(
        PRECACHE_OPTIONAL_URLS.map(async (assetUrl) => {
          const response = await fetch(
            new Request(assetUrl, { cache: "reload" })
          );
          if (response.ok) {
            await cache.put(assetUrl, response.clone());
          }
        })
      );
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== SHELL_CACHE && key !== ASSETS_CACHE)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || typeof data !== "object") return;

  if (data.type === "SKIP_WAITING") {
    self.skipWaiting();
    return;
  }

  if (data.type === "CLEAR_RUNTIME_CACHES") {
    event.waitUntil(caches.delete(ASSETS_CACHE));
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (shouldBypassRequest(request, url)) {
    return;
  }

  // 1. Document navigations: Network-First with cached /offline fallback
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          return await fetch(request);
        } catch {
          const shellCache = await caches.open(SHELL_CACHE);
          const cachedOffline = await shellCache.match(OFFLINE_URL);
          if (cachedOffline) {
            return cachedOffline;
          }
          return new Response(
            "<!doctype html><html lang=\\"en\\"><head><meta charset=\\"utf-8\\"><meta name=\\"viewport\\" content=\\"width=device-width,initial-scale=1\\"><title>Offline</title></head><body style=\\"background:#08090D;color:#EEF0FF;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center;padding:24px\\"><div><h1>You're Offline</h1><p>Reconnect to the internet to continue your AI interview prep.</p></div></body></html>",
            {
              status: 503,
              headers: { "Content-Type": "text/html; charset=utf-8" },
            }
          );
        }
      })()
    );
    return;
  }

  // 2. Precached shell assets: Cache-First
  if (PRECACHE_SET.has(url.pathname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL_CACHE);
        const cached = await cache.match(url.pathname);
        if (cached) {
          return cached;
        }
        const response = await fetch(request);
        if (isCacheableResponse(response)) {
          cache.put(url.pathname, response.clone()).catch(() => {});
        }
        return response;
      })()
    );
    return;
  }

  // 3. Production immutable Next.js static bundles: Cache-First (bypass in dev)
  if (isImmutableStaticAsset(url.pathname)) {
    if (IS_DEV) {
      return;
    }

    event.respondWith(
      (async () => {
        const cache = await caches.open(ASSETS_CACHE);
        const cached = await cache.match(request);
        if (cached) {
          return cached;
        }
        const response = await fetch(request);
        if (isCacheableResponse(response)) {
          cache
            .put(request, response.clone())
            .then(() => trimCache(ASSETS_CACHE, MAX_ASSET_ENTRIES))
            .catch(() => {});
        }
        return response;
      })()
    );
    return;
  }

  // 4. Local public assets: Stale-While-Revalidate
  if (isLocalPublicAsset(url.pathname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(ASSETS_CACHE);
        const cached = await cache.match(request);

        const networkPromise = fetch(request)
          .then((response) => {
            if (isCacheableResponse(response)) {
              cache
                .put(request, response.clone())
                .then(() => trimCache(ASSETS_CACHE, MAX_ASSET_ENTRIES))
                .catch(() => {});
            }
            return response;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }

        const networkResponse = await networkPromise;
        if (networkResponse) {
          return networkResponse;
        }

        return new Response("", { status: 504, statusText: "Offline" });
      })()
    );
  }
});
`;
}
