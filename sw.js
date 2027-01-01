const CACHE = 'gym-v29';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// The app page itself: try the network first (so updates show on the next open), fall back to the saved copy
// after 3 seconds or with no signal. Icons etc.: saved copy first. Database and food-search calls are never cached.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.searchParams.has('net')) return; // connection check: must reach the internet
  if (url.hostname.endsWith('supabase.co') || url.hostname.endsWith('openfoodfacts.org')) return;
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const saved = cache.match('./index.html');
      try {
        const res = await Promise.race([fetch(req, {cache:'no-store'}), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 3000))]);
        if (res.ok) cache.put('./index.html', res.clone());
        return res;
      } catch { return (await saved) || fetch(req); }
    })());
    return;
  }
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, {ignoreSearch: req.mode === 'navigate'})
      || (req.mode === 'navigate' ? await cache.match('./index.html') : undefined);
    const net = fetch(req).then(res => {
      if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
      return res;
    }).catch(() => hit);
    return hit || net;
  })());
});
