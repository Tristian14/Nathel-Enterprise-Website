/* Nathel Enterprise // RSI Terminal Service Worker (v1.3.2)
 * Subdirectory-safe scope: './' (https://nathelent.com/rsi-app/)
 * Strategy:
 *   - Network-first (never stale-cached) for Apps Script JSON feeds (script.google.com & googleusercontent.com)
 *   - Stale-while-revalidate for static PWA shell assets
 */

const SHELL_CACHE = 'ne-rsi-shell-v1.3.2';
const FEED_CACHE = 'ne-rsi-feed-v1.3.2';

const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== SHELL_CACHE && k !== FEED_CACHE)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  const isAppsScriptFeed =
    url.hostname.includes('script.google.com') ||
    url.hostname.includes('googleusercontent.com');

  // 1. Network-first (never stale-cached) for live Google Apps Script JSON requests
  if (isAppsScriptFeed) {
    event.respondWith(
      fetch(req, { cache: 'no-store', redirect: 'follow' })
        .then((networkRes) => {
          const clone = networkRes.clone();
          caches.open(FEED_CACHE).then((cache) => cache.put(req, clone)).catch(() => {});
          return networkRes;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // 2. Stale-while-revalidate for static app shell & same-origin assets
  event.respondWith(
    caches.open(SHELL_CACHE).then((cache) =>
      cache.match(req).then((cachedRes) => {
        const networkFetch = fetch(req)
          .then((networkRes) => {
            if (networkRes && networkRes.status === 200 && (url.origin === self.location.origin)) {
              cache.put(req, networkRes.clone());
            }
            return networkRes;
          })
          .catch(() => cachedRes);

        return cachedRes || networkFetch;
      })
    )
  );
});
