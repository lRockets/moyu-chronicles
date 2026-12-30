import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function offlineGame(): Plugin {
  return {
    name: 'moyu-offline',
    apply: 'build',
    writeBundle({ dir }, bundle) {
      if (!dir) return;
      const assets = readdirSync('public/assets', { recursive: true, withFileTypes: true })
        .filter(file => file.isFile())
        .map(file => join(file.parentPath, file.name).replaceAll('\\', '/').slice('public/'.length));
      const files = [...new Set([...Object.keys(bundle), 'manifest.json', ...assets])].sort();
      const worker = readFileSync('scripts/sw.js', 'utf8');
      const hash = createHash('sha256').update(worker);
      for (const file of files) hash.update(file).update(readFileSync(join(dir, file)));
      const release = hash.digest('hex').slice(0, 16);
      writeFileSync(join(dir, 'sw.js'),
        `const RELEASE = '${release}';\nconst FILES = ${JSON.stringify(files)};\n${worker}`);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), offlineGame()],
  build: {
    rollupOptions: {
      output: { manualChunks: { react: ['react','react-dom'] } },
    },
  },
  server: {
    host: true,
    port: 5173,
    proxy: { '/api/game': 'http://127.0.0.1:48329' },
  },
});
