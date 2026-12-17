// Service Worker: Offline-Cache für Elfenhaus und Türchen
// Strategie: erst Netz (Updates kommen sofort an), bei fehlendem Netz der Cache.
const CACHE = 'elfenhaus-202612171234';
const ASSETS = [
  './',
  './index.html',
  './house.css?v=202612171234',
  './house.js?v=202612171234',
  './reminder.js?v=202612171234',
  './erinnerung.ics',
  './fonts/caveat-latin.woff2',
  './tuerchen-3.html',
  './tuerchen-5.html',
  './tuerchen-6.html',
  './tuerchen-8.html',
  './tuerchen-10.html',
  './tuerchen-11.html',
  './tuerchen-12.html',
  './tuerchen-14.html',
  './tuerchen-15.html',
  './tuerchen-18.html',
  './schneeball.js?v=202612171234',
  './schneeball.css?v=202612171234',
  './tuerchen-14.js?v=202612171234',
  './tuerchen-15.js?v=202612171234',
  './krimi.css?v=202612171234',
  './assets/krimi/faelle.js?v=202612171234',
  './assets/sandbild/levels.js?v=202612171234',
  './assets/sprites/truck-rot-2.webp',
  './assets/sandbild/mona.webp',
  './assets/sandbild/mainz.webp',
  './runner.css?v=202612171234',
  './runner.js?v=202612171234',
  './dorf.css?v=202612171234',
  './dorf.js?v=202612171234',
  './assets/3d/elf.glb',
  './pins.css?v=202612171234',
  './pins-engine.js?v=202612171234',
  './pins.js?v=202612171234',
  './snake.css?v=202612171234',
  './snake.js?v=202612171234',
  './find.css?v=202612171234',
  './find.js?v=202612171234',
  './assets/wimmelbild-6.webp',
  './truck.css?v=202612171234',
  './truck.js?v=202612171234',
  './install.css?v=202612171234',
  './lights.css?v=202612171234',
  './styles.css?v=202612171234',
  './door.css?v=202612171234',
  './install.js?v=202612171234',
  './effects.js?v=202612171234',
  './music.js?v=202612171234',
  './puzzle.js?v=202612171234',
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
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== 'elfenhaus-meta').map((k) => caches.delete(k))))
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
        // offline: nur exakt passende Version liefern (sonst passt altes JS nicht zum neuen HTML);
        // Seiten selbst dürfen ohne Query-Parameter gefunden werden
        caches.match(req).then((hit) => {
          if (hit) return hit;
          if (req.mode === 'navigate') {
            return caches.match(req, { ignoreSearch: true }).then((page) => page || caches.match('./index.html'));
          }
          return undefined;
        })
      )
  );
});

/* ---------- Morgen-Erinnerung ohne Server (Periodic Background Sync) ----------
 * Der Browser weckt den Service Worker etwa einmal täglich (nur installierte App,
 * Android/Chrome). Ab 6 Uhr wird einmal pro Tag an das aktuelle Türchen erinnert.
 */
const REMINDER_TAG = 'tuerchen-morgens';
const META_CACHE = 'elfenhaus-meta';

async function lastReminderDay() {
  const res = await (await caches.open(META_CACHE)).match('./__letzte-erinnerung');
  return res ? res.text() : '';
}

async function rememberReminder(key) {
  await (await caches.open(META_CACHE)).put('./__letzte-erinnerung', new Response(key));
}

async function remindIfDue(force) {
  const now = new Date();
  if (now.getFullYear() !== 2026 || now.getMonth() !== 11) return;
  const day = now.getDate();
  if (day > 24) return;
  if (!force && now.getHours() < 6) return;
  const key = '2026-12-' + day;
  if (!force && (await lastReminderDay()) === key) return;
  await rememberReminder(key);
  const body = day === 24
    ? 'Heiligabend! Das letzte Fenster im Elfenhaus wartet auf dich. 🎄✨'
    : 'Guten Morgen! ☀️ Türchen ' + day + ' im Elfenhaus wartet auf dich.';
  await self.registration.showNotification('Adventskalender 🎄', {
    body: body,
    icon: './icons/icon-192.png',
    badge: './icons/favicon-32.png',
    tag: 'tuerchen-erinnerung',
    renotify: true,
    data: { url: './' }
  });
}

self.addEventListener('periodicsync', (event) => {
  if (event.tag === REMINDER_TAG) event.waitUntil(remindIfDue(false));
});

// Testnachricht aus der Seite (Knopf „Probe-Erinnerung“)
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'reminder-test') event.waitUntil(remindIfDue(true));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || './', self.registration.scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url.startsWith(self.registration.scope) && 'focus' in c) return c.focus();
      }
      return self.clients.openWindow(url);
    })
  );
});
