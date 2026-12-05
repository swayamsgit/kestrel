// Kestrel service worker. Pages: network first, so a new deploy shows up on the next load; falls back to cache offline.
// Everything else on this origin: cache first. Fonts: stale while revalidate.
const V = 'kestrel-v1';
const CORE = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
    const r = e.request; if (r.method !== 'GET') return;
    const u = new URL(r.url);
    if (r.mode === 'navigate') {
        e.respondWith(fetch(r).then((res) => { const cp = res.clone(); caches.open(V).then((c) => c.put('./', cp)); return res; }).catch(() => caches.match('./')));
        return;
    }
    if (u.origin === location.origin) { e.respondWith(caches.match(r).then((hit) => hit || fetch(r).then((res) => { const cp = res.clone(); caches.open(V).then((c) => c.put(r, cp)); return res; }))); return; }
    if (/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {
        e.respondWith(caches.open(V).then((c) => c.match(r).then((hit) => { const net = fetch(r).then((res) => { c.put(r, res.clone()); return res; }).catch(() => hit); return hit || net; })));
    }
});
