import { defineConfig } from 'vite';
import { resolve, dirname } from 'node:path';
import { readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const worksDir = resolve(root, 'works');

// 自动发现 works/<slug>/index.html，每个作品都是一个独立页面
const workEntries = existsSync(worksDir)
  ? Object.fromEntries(
      readdirSync(worksDir, { withFileTypes: true })
        .filter((d) => d.isDirectory() && existsSync(resolve(worksDir, d.name, 'index.html')))
        .map((d) => [d.name, resolve(worksDir, d.name, 'index.html')])
    )
  : {};

export default defineConfig({
  base: './',
  build: {
    chunkSizeWarningLimit: 800, // three.js 本身就有 ~500 kB
    rollupOptions: {
      input: { main: resolve(root, 'index.html'), ...workEntries },
    },
  },
});
