// Bump this when a deployed shell needs to evict stale cached module URLs.
// IndexedDB is separate and is intentionally never touched by this cache reset.
const CACHE_NAME = "diveframe-shell-v19";
const APP_SHELL = [
  "/",
  "/settings",
  "/about",
  "/android",
  "/compose",
  "/memo",
  "/memos",
  "/map",
  "/catalog",
  "/catalog/device-additions",
  "/catalog/supplement",
  "/sqljs-provenance.json",
  "/manifest.webmanifest",
  "/icons/diveframe-icon.svg",
  "/icons/diveframe-192.png",
  "/icons/diveframe-512.png",
  "/icons/diveframe-maskable-512.png",
  "/icons/diveframe-apple-touch.png",
  "/backgrounds/bubbles-bg.jpg",
  "/maps/world-dive-map.svg",
  "/maps/world-dive-map-light.svg",
  "/maps/world-dive-map-detail.svg",
  "/maps/world-dive-map-detail-light.svg",
  "/examples/sample-dive.uddf",
  "/examples/dive-site-catalog-ai-prompt.md",
  "/overlay-fonts.css",
];

self.addEventListener("install", (event) => {
  event.waitUntil(cacheAppShell().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith("diveframe-") && name !== CACHE_NAME)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/")
  ) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          await cacheSuccessfulResponse(request, response);
          return response;
        })
        .catch(async () => {
          const pathname =
            url.pathname.length > 1
              ? url.pathname.replace(/\/+$/, "")
              : url.pathname;
          return (
            (await matchCurrentCache(request)) ||
            (await matchCurrentCache(pathname)) ||
            matchCurrentCache("/")
          );
        }),
    );
    return;
  }

  event.respondWith(
    matchCurrentCache(request).then(
      (cached) =>
        cached ||
        fetch(request).then(async (response) => {
          await cacheSuccessfulResponse(request, response);
          return response;
        }),
    ),
  );
});

function matchCurrentCache(request) {
  return caches.open(CACHE_NAME).then((cache) => cache.match(request));
}

async function cacheSuccessfulResponse(request, response) {
  if (!response.ok) return;
  // Await the write while the fetch event is alive; an unobserved cache.put()
  // can be terminated before it finishes on mobile browsers. Cache quota
  // failures must not block the live network response.
  await caches
    .open(CACHE_NAME)
    .then((cache) => cache.put(request, response.clone()))
    .catch(() => undefined);
}

/**
 * Cache both the shell documents and their hashed CSS/module dependencies.
 * cache.addAll(APP_SHELL) alone stores HTML but not the scripts it references,
 * so a newly installed PWA could render a blank page on its first offline run.
 */
async function cacheAppShell() {
  const cache = await caches.open(CACHE_NAME);
  try {
    const assets = new Set();
    const batchSize = 6;
    for (let index = 0; index < APP_SHELL.length; index += batchSize) {
      const batch = APP_SHELL.slice(index, index + batchSize);
      await Promise.all(
        batch.map(async (path) => {
          const response = await fetch(path, { cache: "reload" });
          if (!response.ok) throw new Error(`Unable to cache app shell: ${path}`);
          await cache.put(path, response.clone());
          if (path === "/sqljs-provenance.json") {
            const manifest = await response.clone().json();
            if (!/^\/sql-wasm\.[a-f0-9]{64}\.wasm$/.test(manifest.wasmPath)) {
              throw new Error("Invalid sql.js WASM cache path");
            }
            assets.add(manifest.wasmPath);
          }
          if ((response.headers.get("content-type") || "").includes("text/html")) {
            discoverShellAssets(await response.text(), assets);
          }
        }),
      );
    }
    const assetList = [...assets];
    for (let index = 0; index < assetList.length; index += batchSize) {
      await Promise.all(
        assetList.slice(index, index + batchSize).map(async (path) => {
          const response = await fetch(path, { cache: "reload" });
          if (!response.ok) throw new Error(`Unable to cache app asset: ${path}`);
          await cache.put(path, response);
        }),
      );
    }
  } catch (error) {
    await caches.delete(CACHE_NAME).catch(() => undefined);
    throw error;
  }
}

function discoverShellAssets(html, assets) {
  for (const match of html.matchAll(/\b(?:src|href)=["']([^"'#]+)["']/g)) {
    const url = new URL(match[1], self.location.origin);
    if (
      url.origin === self.location.origin &&
      !url.pathname.startsWith("/api/") &&
      !APP_SHELL.includes(url.pathname)
    ) {
      assets.add(`${url.pathname}${url.search}`);
    }
  }
}
