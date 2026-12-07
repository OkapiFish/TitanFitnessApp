const CACHE_NAME = 'titan-pwa-v7';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/icon.svg',
  './css/tokens.css',
  './css/app.css',
  './js/app.js',
  './js/data/seed.js',
  './js/db/store.js',
  './js/utils/calculators.js',
  './js/utils/portability.js',
  './js/engine/progression.js',
  './js/engine/analytics.js',
  './js/engine/ranks.js',
  './js/engine/discipline.js',
  './js/components/bodyHeatmap.js',
  './js/components/trendChart.js',
  './js/components/ranksView.js',
  './js/components/disciplineView.js',
  './js/components/restTimer.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
