import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

const releasePattern = /^[0-9a-f]{16}$/;
const build =
  typeof document === 'undefined'
    ? undefined
    : document.querySelector<HTMLMetaElement>('meta[name="moyu-build"]')?.content;
export const buildLabel = build?.slice(0, 8) ?? '开发版';

async function latestBuild() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch('./version.json?check=' + Date.now(), {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) throw new Error('无法读取版本信息');
    const { release } = await response.json();
    if (typeof release !== 'string' || !releasePattern.test(release)) throw new Error('版本信息无效');
    return release;
  } finally {
    clearTimeout(timer);
  }
}

function register() {
  return navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
}

// The running page can predate the worker that already controls this tab.
async function installedRelease() {
  const worker = navigator.serviceWorker.controller;
  if (!worker) return null;
  const channel = new MessageChannel();
  try {
    return await new Promise<string | null>((resolve) => {
      const timer = setTimeout(() => resolve(null), 1200);
      channel.port1.onmessage = (event) => {
        clearTimeout(timer);
        resolve(event.data);
      };
      worker.postMessage('moyu-version', [channel.port2]);
    });
  } finally {
    channel.port1.close();
  }
}

export function useGameUpdates(game: RefObject<{ saveGame(): boolean }>) {
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState('');
  const [available, setAvailable] = useState('');
  const [dismissed, dismiss] = useState(false);
  const [failed, setFailed] = useState(false);
  const request = useRef(false);
  const lastNotice = useRef('');
  const reloading = useRef(false);

  const apply = useCallback(() => {
    if (reloading.current) return;
    if (game.current && !game.current.saveGame()) {
      setFailed(true);
      dismiss(false);
      return;
    }
    reloading.current = true;
    if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) {
      const url = new URL(location.href);
      url.searchParams.set('update', String(Date.now()));
      location.replace(url.href);
    } else window.location.reload();
  }, [game]);

  const announce = useCallback(
    (release: string, manual: boolean) => {
      if (release === build || !releasePattern.test(release) || reloading.current) return;
      if (document.hidden || (!manual && lastNotice.current === release)) return;
      lastNotice.current = release;
      setMessage('新版已就绪');
      setAvailable(release);
      dismiss(false);

      if (game.current) {
        setFailed(!game.current.saveGame());
      } else {
        // One automatic reload per target if an edge node temporarily lags behind.
        try {
          const key = 'moyu-reload:' + location.pathname;
          if (sessionStorage.getItem(key) === release) return;
          sessionStorage.setItem(key, release);
          apply();
        } catch {
          // Storage unavailable: keep the manual update button.
        }
      }
    },
    [game, apply]
  );

  const check = useCallback(
    async (manual = false) => {
      if (request.current || reloading.current) return;
      if (!build) {
        setMessage('本地开发模式无需更新');
        return;
      }
      request.current = true;
      setChecking(true);
      try {
        const release = await latestBuild();
        if (release === build) {
          setMessage('已是最新版本');
          setAvailable('');
          lastNotice.current = '';
          // A network-first navigation can load the new UI before the browser checks sw.js.
          // Retry the offline download on foreground/online even if the UI is already current.
          if (
            'serviceWorker' in navigator &&
            (manual || (navigator.serviceWorker.controller && (await installedRelease()) !== build))
          ) {
            const reg = await register();
            if (!reg.installing && !reg.waiting) await reg.update();
          }
        } else if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
          if ((await installedRelease()) === release) {
            announce(release, manual);
          } else {
            setMessage('正在下载新版，当前游戏可继续');
            const registration = await register();
            if (!registration.installing && !registration.waiting) await registration.update();
            const installing = registration.installing;
            const failed = () => setMessage('新版未下载完成，请稍后重试');
            if (installing) {
              installing.addEventListener('statechange', () => {
                if (installing.state === 'redundant') failed();
              });
            } else if ((await installedRelease()) === release) {
              announce(release, manual);
            } else if (!registration.waiting) failed();
          }
        } else {
          announce(release, manual);
        }
      } catch {
        setMessage('暂时无法检查更新，请联网后重试');
      } finally {
        request.current = false;
        setChecking(false);
      }
    },
    [announce]
  );

  useEffect(() => {
    if (!build) return;
    const resume = () => {
      if (!document.hidden) void check();
    };
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'moyu-ready' && typeof event.data.release === 'string') {
        announce(event.data.release, false);
      }
    };
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onMessage);
      void register().catch((err) => console.warn('离线资源注册失败', err));
    }
    resume();
    const timer = window.setInterval(resume, 120000);
    window.addEventListener('online', resume);
    window.addEventListener('pageshow', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', resume);
      window.removeEventListener('pageshow', resume);
      document.removeEventListener('visibilitychange', resume);
      if ('serviceWorker' in navigator) navigator.serviceWorker.removeEventListener('message', onMessage);
    };
  }, [announce, check]);

  return {
    checking,
    message,
    check,
    apply,
    available,
    failed,
    visible: !!available && !dismissed,
    later: () => dismiss(true),
  };
}
