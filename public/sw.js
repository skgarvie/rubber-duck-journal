// rubber-duck service worker: cache-first app shell for full offline use.
//
// RELEASING: bump CACHE_VERSION whenever any file in public/ changes, and add
// any new files to ASSETS. Otherwise installed apps keep serving the old cache.

const CACHE_VERSION = 'v11';
const CACHE_NAME = `rubber-duck-${CACHE_VERSION}`;

// Paths are relative to this file, so the app works under a GitHub Pages sub-path.
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './js/app.js',
  './js/router.js',
  './js/db.js',
  './js/dates.js',
  './js/moods.js',
  './js/settings.js',
  './js/reminder.js',
  './js/push.js',
  './js/push-config.js',
  './js/ui.js',
  './js/components.js',
  './js/views/today.js',
  './js/views/entries.js',
  './js/views/entry-detail.js',
  './js/views/settings.js',
  './js/views/settings-push.js',
  './js/views/calendar.js',
  './js/dev-seed.js',
  './icons/icon.svg',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('rubber-duck-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) return;

  // Navigations (including ones with a query string) get the cached app shell.
  if (request.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html').then((cached) => cached || fetch(request))
    );
    return;
  }

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => cached || fetch(request))
  );
});

// ---------- Push notifications ----------
// Sent by .github/workflows/reminder.yml. Payload: { type, title, body, url, tag }.
// iOS requires every push to show a notification (silent pushes get the
// subscription revoked), so the daily reminder can't be skipped here; instead
// its text changes when today's entry is already written.

self.addEventListener('push', (event) => {
  event.waitUntil(handlePush(event));
});

async function handlePush(event) {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data?.text() };
  }

  const title = data.title || 'rubber-duck 🦆';
  let body = data.body || 'How was your day? Tell the duck.';

  if (data.type === 'daily' || !data.type) {
    try {
      if (await hasEntryFor(localDateKey())) body = 'Already written today ✓ Nice one.';
    } catch {
      /* IndexedDB unavailable: keep the default text */
    }
  }

  return self.registration.showNotification(title, {
    body,
    tag: data.tag || data.type || 'rubber-duck',
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    data: { url: data.url || './#/today' },
  });
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || './#/today', self.registration.scope);
  event.waitUntil(openTarget(target));
});

async function openTarget(target) {
  if (target.origin === self.location.origin) {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find((client) => client.url.startsWith(self.registration.scope));
    if (existing) {
      await existing.focus();
      return existing.navigate(target.href).catch(() => {});
    }
  }
  return self.clients.openWindow(target.href);
}

// Same as dateKey() in js/dates.js (local date, never UTC).
function localDateKey(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Read-only peek at the entries store from js/db.js (database rubber-duck, store entries).
function hasEntryFor(date) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('rubber-duck');
    open.onerror = () => reject(open.error);
    open.onupgradeneeded = () => open.transaction.abort(); // DB doesn't exist yet: don't create it here
    open.onsuccess = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains('entries')) {
        db.close();
        resolve(false);
        return;
      }
      const req = db.transaction('entries', 'readonly').objectStore('entries').get(date);
      req.onsuccess = () => { db.close(); resolve(Boolean(req.result)); };
      req.onerror = () => { db.close(); reject(req.error); };
    };
  });
}
