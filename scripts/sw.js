// Vite injects the release ID and list of files from this build.
const prefix = 'moyu-chronicles:' + self.registration.scope + ':';
const cacheName = prefix + RELEASE;
const shell = new URL('index.html', self.registration.scope).href;
const assets = new Set(FILES.map(path => new URL(path, self.registration.scope).href));

self.addEventListener('install', event => {
  // Do not activate an incomplete release or replace a running game's scripts.
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll([...assets].map(url => new Request(url, { cache: 'reload' })))
  ));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== cacheName) {
        await caches.delete(key);
      }
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  const url = request.mode === 'navigate' ? shell : request.url;
  if (!assets.has(url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return (await cache.match(url)) || fetch(request);
  })());
});
