const CACHE_NAME = 'r-evo-pwa-v6-0-2';
const APP_SHELL = [
  './',
  './index.html',
  './pwa-sync.js',
  './revo-ux.js',
  './revo-v6.css',
  './revo-v6.js',
  './manifest.json',
  './icons/icon-180.png',
  './icons/icon-512.png',
  './assets/role-ceo.jpg',
  './assets/role-engineer.jpg',
  './assets/role-teacher.jpg',
  './assets/role-hunter.jpg',
  './assets/wp-barbell.jpg',
  './assets/wp-hourglass.jpg',
  './assets/wp-forge.jpg',
  './assets/wp-conduit.jpg',
  './assets/wp-codex.jpg',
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
  const url = new URL(req.url);

  // Never cache Apps Script API calls — those use localStorage cache + Pending Sync Queue
  if (url.hostname.includes('script.google.com') || url.hostname.includes('script.googleusercontent.com')) {
    return;
  }

  // Network-first for HTML so updates propagate smoothly, falling back to cache offline
  if (req.mode === 'navigate' || url.pathname.endsWith('index.html')) {
    event.respondWith(
      fetch(req)
        .then(res => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, clone));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Cache-first for static assets & Chart.js CDN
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
