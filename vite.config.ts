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
      const files = [...new Set([...Object.keys(bundle), 'manifest.json', ...assets])]
        .filter((file) => !/^assets\/view-[^/]+\.js$/.test(file))
        .sort();
      const worker = readFileSync('scripts/sw.js', 'utf8');
      const hash = createHash('sha256').update(worker);
      for (const file of files) hash.update(file).update(readFileSync(join(dir, file)));
      const release = hash.digest('hex').slice(0, 16);
      // Stamp the finished HTML after hashing so the ID is deterministic and non-recursive.
      const page = join(dir, 'index.html');
      const html = readFileSync(page, 'utf8').replace('</head>',
        `  <meta name="moyu-build" content="${release}">\n  </head>`);
      writeFileSync(page, html);
      writeFileSync(join(dir, 'version.json'), JSON.stringify({ release }));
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
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          updates: ['./src/updates.ts'],
          'game-data': ['./src/game/data.ts', './src/game/skins.ts', './src/game/equipment/uniques.ts'],
          'game-renderer': ['./src/game/renderer.ts', './src/game/render/weapon.ts'],
        },
      },
    },
  },
  server: {
    host: true,
    port: 5173,
    proxy: { '/api/game': 'http://127.0.0.1:48329' },
  },
});
