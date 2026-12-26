import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // Set BASE_PATH=/repo-name/ when hosting under a sub-folder (GitHub project pages).
  base: process.env.BASE_PATH ?? '/',
  build: { target: 'es2022', manifest: true, assetsInlineLimit: 0 },
  worker: { format: 'es' },
  server: { port: 5173 },
  preview: { port: 4321, strictPort: true },
});
