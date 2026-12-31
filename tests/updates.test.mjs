import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../scripts/sw.js', import.meta.url), 'utf8');
const scope = 'https://example.test/moyu-chronicles/';
const release = '0123456789abcdef';
const newer = 'fedcba9876543210';
const prefix = 'moyu-chronicles:' + scope + ':';
const shell = scope + 'index.html';
const page = (id) =>
  new Response(
    `<meta name="moyu-build" content="${id}"><script type="module" src="./assets/index-main.js"></script>`,
    { headers: { 'content-type': 'text/html' } }
  );

// Run the production worker against an isolated cache and network.
function fixture() {
  const events = {},
    messages = [],
    stores = new Map();
  const state = { activated: false, failDownload: false, network: () => page(release) };
  const caches = {
    async open(key) {
      if (!stores.has(key)) stores.set(key, new Map());
      const cache = stores.get(key);
      return {
        async addAll(requests) {
          assert.ok(!requests.some((r) => r.url === shell));
          assert.ok(requests.every((r) => r.cache === 'reload'));
          if (state.failDownload) throw new Error('missing asset');
          for (const r of requests) cache.set(r.url, new Response('chunk'));
        },
        async put(key, value) {
          cache.set(key, value);
        },
        async match(key) {
          return cache.get(key.url || key)?.clone();
        },
      };
    },
    async keys() {
      return [...stores.keys()];
    },
    async delete(key) {
      return stores.delete(key);
    },
    async match(request, options) {
      return (await caches.open(options.cacheName)).match(request);
    },
  };
  const self = {
    registration: { scope },
    addEventListener(type, handler) {
      events[type] = handler;
    },
    async skipWaiting() {
      state.activated = true;
    },
    clients: {
      async claim() {},
      async matchAll() {
        return [{ postMessage: (msg) => messages.push(msg) }];
      },
    },
  };
  vm.runInNewContext(source, {
    self,
    caches,
    URL,
    Request,
    AbortController,
    setTimeout,
    clearTimeout,
    RELEASE: release,
    FILES: ['index.html', 'assets/index-main.js'],
    fetch: (...args) => state.network(...args),
  });
  function dispatch(type, options = {}) {
    let task;
    const capture = (promise) => {
      task = promise;
    };
    events[type]({ ...options, waitUntil: capture, respondWith: capture });
    return task;
  }
  const request = (path, mode = 'navigate', method = 'GET') =>
    dispatch('fetch', { request: { url: scope + path, mode, method } });
  return { state, dispatch, request, stores, messages, caches };
}

test('新版资源和首页全部就绪后自动接管，仅清理该游戏更早的缓存', async () => {
  const { state, dispatch, request, stores, caches, messages } = fixture();
  await caches.open('another-app');
  await caches.open(prefix + 'old');
  const previous = await caches.open(prefix + 'previous');
  await previous.put(scope + 'assets/Online-old.js', new Response('old chunk'));
  await dispatch('install');
  assert.ok(state.activated);
  await dispatch('activate');
  assert.deepEqual([...stores.keys()], ['another-app', prefix + 'previous', prefix + release]);
  assert.equal(messages[0].release, release);
  assert.equal(await (await request('assets/Online-old.js', 'cors')).text(), 'old chunk');
  assert.equal(request('version.json?check=1', 'cors'), undefined);
  assert.equal(request('api/game', 'cors', 'POST'), undefined);
});

test('首页联网优先，离线、错误页和脚本未同步时保留上次完整离线版', async () => {
  const { state, dispatch, request } = fixture();
  await dispatch('install');
  const seen = [];
  state.network = (url, options) => {
    seen.push([url, options.cache]);
    return url.endsWith('.js')
      ? new Response('ready', { headers: { 'content-type': 'application/javascript' } })
      : page(newer);
  };
  assert.match(await (await request('?v=old')).text(), new RegExp(newer));
  assert.ok(seen[0][0].startsWith(shell + '?build='));
  assert.equal(seen[0][1], 'no-store');
  for (const network of [
    () => {
      throw new Error('offline');
    },
    () => new Response('error', { status: 503 }),
    () => new Response('<html>network login</html>', { headers: { 'content-type': 'text/html' } }),
    (url) => (url.endsWith('.js') ? new Response('missing', { status: 404 }) : page(newer)),
  ]) {
    state.network = network;
    assert.match(await (await request('')).text(), new RegExp(release));
  }
});

test('部署不同步或资源下载失败时不接管、不删除已有游戏缓存', async () => {
  const { state, dispatch, stores, caches } = fixture();
  await caches.open(prefix + 'previous');
  state.network = () => page(newer);
  await assert.rejects(dispatch('install'), /部署尚未同步/);
  state.network = () => page(release);
  state.failDownload = true;
  await assert.rejects(dispatch('install'), /missing asset/);
  assert.equal(state.activated, false);
  assert.deepEqual([...stores.keys()], [prefix + 'previous']);
});
