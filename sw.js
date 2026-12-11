const cacheName = "surgery-ward-board-v1";
const paths = ["./", "./index.html", "./style.css", "./board.js", "./manifest.webmanifest"];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(paths)));
});
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET" || !paths.some(path => new URL(path, self.registration.scope).href === event.request.url)) return;
  event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
});
