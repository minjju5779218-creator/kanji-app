// 한자 연습장 — offline support
// When you change index.html, bump VERSION so the iPad picks up the new version.
const VERSION = "kanji-v6";
const CORE = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== "kanji-fonts").map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Google Fonts: keep a copy so the textbook-style font works offline
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(
      caches.open("kanji-fonts").then((c) =>
        c.match(req).then((hit) => hit || fetch(req).then((res) => { c.put(req, res.clone()); return res; }).catch(() => hit))
      )
    );
    return;
  }

  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes("/write/")) return; // 한자 쓰기 웹앱은 따로

  // The page itself: always try the newest version first (so updates show up right away),
  // fall back to the saved copy when offline
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req, { cache: "no-cache" })
        .then((res) => { if (res && res.ok) { const copy = res.clone(); e.waitUntil(caches.open(VERSION).then((c) => c.put("./index.html", copy))); } return res; })
        .catch(() => caches.open(VERSION).then((c) => c.match("./index.html")))
    );
    return;
  }

  // Other app files: answer from the saved copy right away, refresh it in the background
  e.respondWith(
    caches.open(VERSION).then((c) =>
      c.match(req, { ignoreSearch: true }).then((hit) => {
        const net = fetch(req).then((res) => { if (res && res.ok) c.put(req, res.clone()); return res; }).catch(() => null);
        if (hit) { e.waitUntil(net); return hit; }
        return net.then((res) => res || (req.mode === "navigate" ? c.match("./index.html") : Response.error()));
      })
    )
  );
});
