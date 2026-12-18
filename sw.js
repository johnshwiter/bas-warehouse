// BAS: shows phone notifications and opens the right page when tapped
const CACHE = "bas-v20";
// every page and file of the site, saved the first time BAS opens, so any page opens with no internet
// (the big face and scanner files are left out: they're saved the first time they're used)
const ALL = ["home.html", "attendance.html", "plan.html", "records.html", "profile.html", "section.html", "book.html", "calendar.html", "camp.html", "ohda.html", "history.html", "help.html", "kada.html", "service.html", "report.html", "team.html", "mizania.html", "news.html", "reservations.html", "item.html", "index.html", "auth.html", "common.js", "i18n.js", "kada.js", "svcq.js", "tours.js", "meeting.html", "listpaste.js", "facescan.js", "photo.js", "scan.js", "supabase-config.js", "bas.css", "logo.png", "logo-gold.png", "badge-72.png", "icon-192.png", "manifest.json", "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"];
// Cloudflare shows pages without ".html" (home.html → /home, index.html → /), so every page is kept under one name: /home, /, …
const pageKey = u => { const x = new URL(u, self.location.href); if (x.origin !== self.location.origin) return x.href; let p = x.pathname.replace(/\.html$/, "").replace(/\/index$/, "/"); return x.origin + p; };
const isPage = u => { const x = new URL(u, self.location.href); return x.origin === self.location.origin && (/\.html$/.test(x.pathname) || !/\.[a-z0-9]+$/i.test(x.pathname)); };
// a page reached through a redirect can't be shown later as it is, so keep a clean copy
const clean = async res => res.redirected ? new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers }) : res;
const keyOf = r => isPage(r.url) ? pageKey(r.url) : r.url;
async function keep(r, res) { if (!res || !res.ok || !(res.type === "basic" || res.type === "cors" || res.redirected)) return; const c = await caches.open(CACHE); await c.put(keyOf(r), await clean(res.clone())); }
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(Promise.allSettled(ALL.map(u => { const r = new Request(u, { cache: "reload" }); return fetch(r).then(res => keep(r, res)); }))); });
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(K => Promise.all(K.filter(k => k.startsWith("bas-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
const OFFLINE = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BAS</title><body style="font-family:system-ui;text-align:center;padding:40px;color:#17196A;background:#F7F4EC"><h2>📴 مفيش نت</h2><p>BAS لسه ما اتحفظش على الجهاز ده. افتحه مرة وفيه نت، وبعد كده هيفتح من غير نت.</p><p dir="ltr">No internet, and BAS isn\'t saved on this device yet. Open it once with internet first.</p><button onclick="location.reload()" style="padding:10px 18px;border-radius:10px;border:0;background:#17196A;color:#fff">↻</button></body>';
// pages and files: from the internet when there is some (so updates arrive), from the saved copy when there isn't
self.addEventListener("fetch", e => {
  const r = e.request; if (r.method !== "GET") return;
  const u = new URL(r.url);
  const own = u.origin === self.location.origin && !/^\/(api|rest|auth|storage|functions|realtime)\//.test(u.pathname);
  const lib = u.hostname === "cdn.jsdelivr.net";
  if (!own && !lib) return;                       // the database and the AI are never cached
  if (own && /\.(bin)$/.test(u.pathname)) return;  // the big face files are cached by the browser itself
  e.respondWith(fetch(r).then(res => { e.waitUntil(keep(r, res).catch(() => {})); return res; }).catch(async () => {
    const c = await caches.open(CACHE);
    const m = await c.match(keyOf(r), { ignoreSearch: own }) || await c.match(r, { ignoreSearch: own });
    if (m) return m;
    if (r.mode === "navigate") return (await c.match(pageKey("home.html"))) || (await c.match(pageKey("index.html"))) || new Response(OFFLINE, { headers: { "content-type": "text/html; charset=utf-8" } });
    return Response.error();
  }));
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
// the phone swapped the subscription on its own: make the new one now; the app saves it next time it opens
self.addEventListener("pushsubscriptionchange", e => {
  const o = e.oldSubscription && e.oldSubscription.options;
  if (!o || !o.applicationServerKey) return;
  e.waitUntil(self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: o.applicationServerKey }).catch(() => {}));
});
