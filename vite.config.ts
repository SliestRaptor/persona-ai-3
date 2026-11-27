import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';

import pacote from './package.json' with { type: 'json' };

export default defineConfig({
  plugins: [svelte()],
  define: { __VERSAO__: JSON.stringify(pacote.version) },
  // Caminhos relativos: o app funciona na raiz de um domínio ou numa subpasta (GitHub Pages).
  base: './',
  build: { target: 'es2022' },
  // 6.0.0: the local AI runs in a Web Worker (WebLLM); the worker is a module like the app.
  worker: { format: 'es' },
  test: { environment: 'node', include: ['src/**/*.test.ts', 'tests/**/*.test.mjs'], passWithNoTests: true },
});
