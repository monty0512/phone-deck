import { svelte } from '@sveltejs/vite-plugin-svelte';
import fs from 'node:fs';
import { defineConfig } from 'vite';

const { version } = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

export default defineConfig({
  define: { __VERSION__: JSON.stringify(version) },
  plugins: [svelte({ configFile: false })],
  build: { target: 'es2020', rollupOptions: { input: { index: 'web/index.html', settings: 'web/settings.html' } } },
});
