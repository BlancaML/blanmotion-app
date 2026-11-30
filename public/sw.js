// Service worker: lets the installed app open even without internet, showing a friendly offline page.
//
// Privacy: it never stores your pages or data. Only the offline page and the app icons are saved on
// the phone. Everything else always comes fresh from the internet.

const CACHE = "life-hub-offline-v1";
const OFFLINE_URL = "/offline.html";
const PRECACHE = [OFFLINE_URL, "/icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  // Remove offline pages from older versions of this file.
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  // Only page visits (not data, images or form posts): try the internet first, offline page if it fails.
  if (event.request.mode !== "navigate") return;
  event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE_URL)));
});
