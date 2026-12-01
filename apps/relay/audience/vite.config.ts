import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The phone app is served by the relay Worker as static assets (apps/relay/wrangler.jsonc).
export default defineConfig({
  plugins: [react()],
  build: {
    // US-085-AC2: iOS 15 Safari and Chrome 109.
    target: ['safari15', 'chrome109'],
    outDir: '../dist/public',
    emptyOutDir: true,
    // US-085-AC4: fonts stay separate files, never base64 inside the CSS.
    assetsInlineLimit: 0,
  },
});
