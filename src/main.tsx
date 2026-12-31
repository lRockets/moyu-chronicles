/// <reference types="vite/client" />
import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/gothic.css';
import App from './App';

// Use the bundled CSS font stack immediately. Optional web fonts never block startup.
if (navigator.onLine) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href =
    'https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;900&family=Noto+Serif+SC:wght@500;700;900&display=swap';
  document.head.appendChild(link);
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const promptUpdate = (worker: ServiceWorker) => {
    if (!navigator.serviceWorker.controller || document.getElementById('release-note')) return;
    const bar = document.createElement('aside');
    bar.id = 'release-note';
    bar.className = 'gothic-panel';
    const message = document.createElement('span');
    message.textContent = '新版本已就绪，更新将结束当前试炼或魔塔挑战。';
    const apply = document.createElement('button'),
      later = document.createElement('button');
    apply.className = later.className = 'gothic-btn';
    apply.textContent = '保存并更新';
    later.textContent = '稍后';
    later.onclick = () => bar.remove();
    const save = () => window.dispatchEvent(new Event('moyu-update', { cancelable: true }));
    apply.onclick = () => {
      if (!save()) {
        message.textContent = '保存失败，请先导出备份';
        return;
      }
      if (worker.state === 'activated' || worker.state === 'redundant') {
        location.reload();
        return;
      }
      apply.disabled = true;
      const reload = () => {
        if (save()) location.reload();
        else {
          apply.disabled = false;
          message.textContent = '保存失败，已取消刷新';
        }
      };
      navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });
      worker.postMessage('activate-update');
    };
    bar.append(message, apply, later);
    document.body.append(bar);
  };
  navigator.serviceWorker
    .register('./sw.js', { updateViaCache: 'none' })
    .then((reg) => {
      const watch = () => {
        if (reg.waiting) promptUpdate(reg.waiting);
        const installing = reg.installing;
        installing?.addEventListener('statechange', () => {
          if (installing.state === 'installed') promptUpdate(installing);
        });
      };
      watch();
      reg.addEventListener('updatefound', watch);
      reg.update().catch(() => {});
      let lastCheck = Date.now();
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && navigator.onLine && Date.now() - lastCheck > 60_000) {
          lastCheck = Date.now();
          reg.update().catch(() => {});
        }
      });
    })
    .catch((error) => {
      console.warn('离线资源注册失败', error);
    });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
