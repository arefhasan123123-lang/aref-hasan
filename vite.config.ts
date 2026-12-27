import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { site } from './src/data.ts';

export default defineConfig(({ isPreview }) => ({
  plugins: [react()],
  // GitHub Pages serves the site from a folder. It is the same one here, so what is tested is what goes online.
  base: new URL(site.url).pathname,
  // Built, every page is a file of its own. An address without one has to fail in the preview as it does online.
  appType: isPreview ? 'mpa' : 'spa',
  build: { target: 'es2022', manifest: true, assetsInlineLimit: 0 },
  worker: { format: 'es' },
  server: { port: 5173 },
  preview: { port: 4321, strictPort: true },
}));
