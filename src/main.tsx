/// <reference types="vite/client" />
import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/gothic.css';
import App from './App';

// Use the bundled CSS font stack immediately. Optional web fonts never block startup.
if (navigator.onLine) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;900&family=Noto+Serif+SC:wght@500;700;900&display=swap';
  document.head.appendChild(link);
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    // Guard against reload loops if two deployments overlap within 10s
    try {
      const last = Number(sessionStorage.getItem('moyu_sw_reloaded_at') || 0);
      if (Date.now() - last < 10_000) return;
      sessionStorage.setItem('moyu_sw_reloaded_at', String(Date.now()));
    } catch {
      // ignore storage errors
    }
    reloading = true;
    window.location.reload();
  });

  navigator.serviceWorker
    .register('./sw.js', { updateViaCache: 'none' })
    .then((reg) => {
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
