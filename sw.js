const CACHE = "storyforge-v2";
const ASSETS = ["./", "./index.html", "./styles.css?v=20261212", "./app.js?v=20261212c"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)));
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
});
