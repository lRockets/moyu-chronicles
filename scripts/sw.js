// RELEASE and FILES are injected by Vite. Keep registrations at the same URL across upgrades.
const scope = self.registration.scope;
const prefix = 'moyu-chronicles:' + scope + ':';
const cacheName = prefix + RELEASE;
const shell = new URL('index.html', scope).href;
const assets = new Set(FILES.map((path) => new URL(path, scope).href));
assets.delete(shell);

async function fetchShell(key, timeout) {
  const url = new URL(shell);
  url.searchParams.set('build', key);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url.href, { cache: 'no-store', signal: controller.signal });
    if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) {
      throw new Error('游戏首页暂时不可用');
    }
    const html = await response.clone().text();
    const id = html.match(/<meta name="moyu-build" content="([a-f0-9]{16})">/)?.[1];
    if (!id) throw new Error('游戏首页缺少版本信息');
    return { response, id, html };
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      // Never pair a stale CDN shell with chunks from a different deployment.
      const { response, id } = await fetchShell(RELEASE, 15000);
      if (id !== RELEASE) throw new Error('部署尚未同步');
      const cache = await caches.open(cacheName);
      const exists = await cache.match(shell);
      try {
        await cache.addAll([...assets].map((url) => new Request(url, { cache: 'reload' })));
        await cache.put(shell, response);
      } catch (error) {
        if (!exists) await caches.delete(cacheName);
        throw error;
      }
      await self.skipWaiting();
    })()
  );
});

// Older clients may still have their “保存并更新” prompt open.
self.addEventListener('message', (event) => {
  if (event.data === 'moyu-version') event.ports[0]?.postMessage(RELEASE);
  if (event.data === 'activate-update') event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Keep one previous release for lazy imports in tabs still playing the old game.
      const older = (await caches.keys()).filter((key) => key.startsWith(prefix) && key !== cacheName);
      await Promise.all(older.slice(0, -1).map((key) => caches.delete(key)));
      await self.clients.claim();
      const tabs = await self.clients.matchAll({ type: 'window' });
      for (const tab of tabs) tab.postMessage({ type: 'moyu-ready', release: RELEASE });
    })()
  );
});

async function navigate(request) {
  try {
    // Avoid both the browser HTTP cache and a stale Pages edge response.
    const { response, id, html } = await fetchShell(Date.now(), 4500);
    if (id !== RELEASE) {
      // Pages can expose the next HTML before its entry point is available.
      const entry = html.match(/<script[^>]+src="(\.\/assets\/index-[\w-]+\.js)"/)?.[1];
      if (!entry) throw new Error('未找到游戏入口');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      try {
        const script = await fetch(new URL(entry, scope).href, { signal: controller.signal });
        if (!script.ok || !/javascript/.test(script.headers.get('content-type') || '')) {
          throw new Error('版本发布中');
        }
      } finally {
        clearTimeout(timer);
      }
    }
    return response;
  } catch {
    // Only installation writes this snapshot. A partial release cannot corrupt it.
    const cache = await caches.open(cacheName);
    return (await cache.match(shell)) || fetch(request);
  }
}

async function loadAsset(request) {
  if (assets.has(request.url)) {
    const cache = await caches.open(cacheName);
    return (await cache.match(request)) || fetch(request);
  }
  for (const key of await caches.keys()) {
    if (!key.startsWith(prefix) || key === cacheName) continue;
    const cached = await caches.match(request, { cacheName: key });
    if (cached) return cached;
  }
  return fetch(request);
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  if (request.mode === 'navigate') {
    event.respondWith(navigate(request));
  } else if (
    assets.has(request.url) ||
    /^assets\/[^/]+-[\w-]+\.(js|css)$/.test(request.url.slice(scope.length))
  ) {
    event.respondWith(loadAsset(request));
  }
});
