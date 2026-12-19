// Service worker: caches the app so it works without internet
const CACHE = "edivence-v4";

const FILES = [
  "./",
  "index.html",
  "style.css",
  "case.css",
  "board.css",
  "splash.css",
  "observations.css",
  "core.js",
  "views.js",
  "board.js",
  "zoom.js",
  "observations.js",
  "script.js",
  "manifest.webmanifest",
  "icon.svg",
  "images/image-1.jpg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;

      return fetch(event.request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          return response;
        })
        .catch(() => caches.match("index.html"));
    })
  );
});
