const V = 'stockai-ios-v5';
const SHELL = ['./', 'index.html', 'core.js', 'privacy.html', 'fonts/playfair-600.ttf', 'fonts/sourcesans-var.ttf', 'icons/gcv-logo.png', 'app.css', 'theme.css', 'app.js', 'market.js', 'account.js', 'vendor/lightweight-charts.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'data/snapshot.json', 'data/universe.json'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting())) });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())) });
/* network-first for our own files (so a redeploy shows up immediately), cache fallback when offline. Live feeds are never cached. */
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)) } return r }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
