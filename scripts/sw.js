// Vite injects the release ID and list of files from this build.
const prefix = 'moyu-chronicles:' + self.registration.scope + ':';
const cacheName = prefix + RELEASE;
const shell = new URL('index.html', self.registration.scope).href;
const assets = new Set(FILES.map(path => new URL(path, self.registration.scope).href));

self.addEventListener('install', event => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then(cache => cache.addAll([...assets].map(url => new Request(url, { cache: 'reload' }))))

  );
});

self.addEventListener('message',event=>{
  if(event.data==='activate-update')event.waitUntil(self.skipWaiting());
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

  // Keep the shell and its hashed assets on the same release until activation.
  if(request.mode==='navigate') {
    event.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(shell))||fetch(request)));
    return;
  }

  const url = request.url;
  if (!assets.has(url)) return;
  // Static hashed assets: Cache-First for instant load and offline play.
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return (await cache.match(url)) || fetch(request);
  })());
});
