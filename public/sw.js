/* my helper dashboard — static shell cache only. No API caching. */
const CACHE = "my-helper-shell-v43";
const PRECACHE = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./data/hk-holidays.json",
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  // Never cache live weather / bus / mtr / parking / radio / FX / map tiles / AED / cameras
  if (
    url.hostname.includes("weather.gov.hk") ||
    url.hostname.includes("hko.gov.hk") ||
    url.hostname.includes("etabus.gov.hk") ||
    url.hostname.includes("etagmb.gov.hk") ||
    url.hostname.includes("rt.data.gov.hk") ||
    url.hostname.includes("dashboard.data.gov.hk") ||
    url.hostname.includes("api.data.gov.hk") ||
    url.hostname.includes("static.data.gov.hk") ||
    url.hostname.includes("mtr.com.hk") ||
    url.hostname.includes("data.one.gov.hk") ||
    url.hostname.includes("td.gov.hk") ||
    url.hostname.includes("ha.org.hk") ||
    url.hostname.includes("openfreemap.org") ||
    url.hostname.includes("hkmapservice.gov.hk") ||
    url.hostname.includes("open.er-api.com") ||
    url.hostname.includes("akamaized.net") ||
    url.hostname.includes("rthk.hk")
  ) {
    return;
  }

  // Cache-first for Vite content-hashed static bundles under /assets/ (instant repeat load)
  const isHashedAsset =
    url.origin === self.location.origin &&
    /\/assets\/.+-[A-Za-z0-9_-]{6,}\.(js|css|woff2?|svg|png)$/.test(url.pathname);
  if (isHashedAsset) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          })
      )
    );
    return;
  }

  // Network-first for the holiday calendar; fall back to cache.
  const isFreshJson = /\/data\/hk-holidays\.json$/.test(url.pathname);
  if (isFreshJson) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then((hit) => hit || new Response("", { status: 504 }))
        )
    );
    return;
  }

  // Network-first for navigations and unhashed app assets; fall back to cache offline
  event.respondWith(
    fetch(request)
      .then((response) => {
        const copy = response.clone();
        if (response.ok && url.origin === self.location.origin) {
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then(
          (hit) =>
            hit ||
            (request.mode === "navigate"
              ? caches.match("./index.html")
              : new Response("", { status: 504 }))
        )
      )
  );
});
