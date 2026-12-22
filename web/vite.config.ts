import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [svelte({ configFile: false })],
  build: { target: 'es2020', rollupOptions: { input: { index: 'web/index.html', settings: 'web/settings.html' } } },
});
