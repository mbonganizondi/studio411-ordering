// Keeps static files for speed and shows a friendly page offline. Prices, orders and dashboard data are never cached.
const CACHE = "s411-v2", OFFLINE = "/offline";
// The offline page's own scripts, styles and fonts are saved with it, whichever pages were visited.
async function prepare() {
  const c = await caches.open(CACHE), page = await fetch(OFFLINE, { cache: "reload" });
  if (!page.ok) throw new Error("Offline page unavailable");
  const files = [...new Set((await page.clone().text()).match(/\/_next\/static\/[^"'\\ )?]+\.(?:js|css|woff2)/g) ?? [])];
  await c.put(OFFLINE, page);
  await c.addAll([...files, "/icons/icon-192.png", "/icons/favicon-32.png", "/brand/wood.webp", "/brand/logo.webp"]);
}
self.addEventListener("install", (e) => { e.waitUntil(prepare().then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  if (u.pathname.startsWith("/_next/static/") || u.pathname.startsWith("/brand/") || u.pathname.startsWith("/food/") || u.pathname.startsWith("/icons/")) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return r; })));
  } else if (e.request.mode === "navigate") e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE)));
});
