// BAS: shows phone notifications and opens the right page when tapped
const CACHE = "bas-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
// pages and files: from the internet when there is some (so updates arrive), from the saved copy when there isn't
self.addEventListener("fetch", e => {
  const r = e.request; if (r.method !== "GET") return;
  const u = new URL(r.url);
  const own = u.origin === self.location.origin && !/^\/(api|rest|auth|storage|functions|realtime)\//.test(u.pathname);
  const lib = u.hostname === "cdn.jsdelivr.net";
  if (!own && !lib) return;                       // the database and the AI are never cached
  if (own && /\.(bin)$/.test(u.pathname)) return;  // the big face files are cached by the browser itself
  e.respondWith(fetch(r).then(res => {
    if (res && res.ok && (res.type === "basic" || res.type === "cors")) { const c = res.clone(); caches.open(CACHE).then(x => x.put(r, c)); }
    return res;
  }).catch(() => caches.match(r, { ignoreSearch: own && u.pathname.endsWith(".html") }).then(m => m || (r.mode === "navigate" ? caches.match("home.html") : Response.error()))));
});
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "BAS", {
    body: d.body || "", icon: "icon-192.png", badge: "badge-72.png", tag: d.tag, data: { url: d.url || "index.html" }
  }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = new URL(e.notification.data && e.notification.data.url || "index.html", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(ws => {
    for (const w of ws) { if ("focus" in w) { w.navigate(url); return w.focus(); } }
    return self.clients.openWindow(url);
  }));
});
