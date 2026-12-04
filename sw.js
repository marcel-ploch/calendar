// Service Worker: Offline-Cache für Elfenhaus und Türchen
// Strategie: erst Netz (Updates kommen sofort an), bei fehlendem Netz der Cache.
const CACHE = 'elfenhaus-202612041817';
const ASSETS = [
  './',
  './index.html',
  './house.css',
  './house.js',
  './fonts/caveat-latin.woff2',
  './tuerchen-3.html',
  './tuerchen-5.html',
  './truck.css',
  './truck.js',
  './install.css',
  './lights.css',
  './styles.css',
  './door.css',
  './install.js',
  './effects.js',
  './music.js',
  './puzzle.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/screenshot-door.jpg',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  // immer beim Server nachfragen (kein veralteter Browser-Cache), offline greift der Cache unten
  const fresh = req.mode === 'navigate'
    ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
    : fetch(req, { cache: 'no-cache' });

  event.respondWith(
    fresh
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(req, { ignoreSearch: true }).then((hit) =>
          hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)
        )
      )
  );
});
