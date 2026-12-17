const CACHE_NAME = 'r-evo-pwa-v7-5-22';
const APP_SHELL = [
  './',
  './index.html',
  './pwa-sync.js',
  './revo-ux.js',
  './revo-v6.css',
  './revo-v7.css',
  './revo-v6.js',
  './manifest.json',
  './icons/icon-180.png',
  './icons/icon-512.png',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Never cache Apps Script API calls — those use localStorage cache + Pending Sync Queue
  if (url.hostname.includes('script.google.com') || url.hostname.includes('script.googleusercontent.com')) {
    return;
  }

  // Network-first (bypassing 10-min GitHub Pages HTTP cache) for HTML & same-origin code/config assets
  const isSameOriginCode = url.origin === self.location.origin && /\.(html|css|js|json)$/i.test(url.pathname);
  if (req.mode === 'navigate' || isSameOriginCode) {
    event.respondWith(
      fetch(req.url, { cache: 'no-cache' })
        .then(res => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then(c => c.put(req, clone));
          }
          return res;
        })
        .catch(() => caches.match(req).then(cached => cached || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)))
    );
    return;
  }

  // Cache-first for static media assets & Chart.js CDN
  event.respondWith(
    caches.match(req).then(cached => {
      if (cached) return cached;
      return fetch(req).then(res => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, clone));
        }
        return res;
      });
    })
  );
});
