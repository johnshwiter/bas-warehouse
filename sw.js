// BAS: shows phone notifications and opens the right page when tapped
const CACHE = "bas-v2";
// every page and file of the site, saved the first time BAS opens, so any page opens with no internet
// (the big face and scanner files are left out: they're saved the first time they're used)
const ALL = ["home.html", "attendance.html", "plan.html", "records.html", "profile.html", "section.html", "book.html", "calendar.html", "camp.html", "ohda.html", "history.html", "help.html", "kada.html", "service.html", "report.html", "team.html", "mizania.html", "news.html", "reservations.html", "item.html", "index.html", "auth.html", "common.js", "i18n.js", "kada.js", "svcq.js", "facescan.js", "photo.js", "scan.js", "supabase-config.js", "bas.css", "logo.png", "badge-72.png", "icon-192.png", "manifest.json", "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"];
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => Promise.allSettled(ALL.map(u => c.add(new Request(u, { cache: "reload" })))))); });
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(K => Promise.all(K.filter(k => k.startsWith("bas-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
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
