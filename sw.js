// Network first, so pages update as soon as they are online; the cache is used when the ward has no signal.
const cacheName = "surgery-ward-board-v13";
const paths = [
  "./", "./index.html", "./team.html", "./surgery-summary.html", "./discharge-practice.html",
  "./style.css", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png",
  "./stages.js", "./specialties.js", "./unit-config.js", "./discharge-flow.js", "./theme.js", "./device-lock.js", "./ward-today.js", "./daily-orders.js",
  "./team-workflow-v2.js", "./firebase-config.js", "./surgery-summary.js", "./surgery-master.js", "./investigations.js", "./surgery-chips.js", "./print-preview.js", "./precheck.js",
  "./lab-pdf.js", "./summary-writer.js", "./ai-draft.js", "./ai-config.js", "./discharge-practice.js", "./practice-cases.js"
];
const pdfEngine = "https://cdn.jsdelivr.net/npm/pdfjs-dist@";
self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(paths)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys()
    .then(names => Promise.all(names.filter(name => name.startsWith("surgery-ward-board-") && name !== cacheName).map(name => caches.delete(name))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  const ownFile = url.origin === self.location.origin && url.pathname.startsWith(new URL(self.registration.scope).pathname);
  if (!ownFile && !request.url.startsWith(pdfEngine)) return;
  event.respondWith(fetch(request, {cache:"no-cache"}).then(response => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(cacheName).then(cache => cache.put(request, copy));
    }
    return response;
  }).catch(() => caches.match(request, {ignoreSearch:true})));
});
