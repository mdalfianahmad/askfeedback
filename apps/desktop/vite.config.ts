import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import { effectiveCsp, serializeCsp } from './csp.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, root, 'VITE_');
  const csp = serializeCsp(effectiveCsp(env.VITE_RELAY_URL || undefined));
  return {
    root,
    plugins: [react()],
    clearScreen: false,
    server: { port: 1420, strictPort: true },
    // US-084-AC3: the preview used by Playwright sends the app's real CSP.
    preview: { port: 4173, strictPort: true, headers: { 'Content-Security-Policy': csp } },
    build: {
      target: ['safari15', 'edge120'],
      outDir: 'dist',
      emptyOutDir: true,
      // Keep fonts and images as files so font-src/img-src 'self' holds (no data: URIs).
      assetsInlineLimit: 0,
    },
  };
});
