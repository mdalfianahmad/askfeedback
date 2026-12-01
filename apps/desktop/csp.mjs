// The app's Content Security Policy. Source of truth: src-tauri/tauri.conf.json (app.security.csp).
// connect-src's relay origin comes from VITE_RELAY_URL (default http://localhost:8787).
// Used by vite.config.ts (preview header for Playwright) and by `npm run tauri:build` (config overlay).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_RELAY_URL = 'http://localhost:8787';

/** @returns {Record<string, string>} */
export function tauriCsp() {
  const conf = JSON.parse(readFileSync(join(here, 'src-tauri', 'tauri.conf.json'), 'utf8'));
  return conf.app.security.csp;
}

/**
 * @param {string} [relayUrl]
 * @returns {Record<string, string>}
 */
export function effectiveCsp(relayUrl = process.env.VITE_RELAY_URL || DEFAULT_RELAY_URL) {
  const origin = new URL(relayUrl).origin; // throws on a malformed URL
  const csp = { ...tauriCsp() };
  csp['connect-src'] = csp['connect-src']
    .split(/\s+/)
    .map((src) => (src === DEFAULT_RELAY_URL ? origin : src))
    .join(' ');
  return csp;
}

/** @param {Record<string, string>} csp */
export function serializeCsp(csp) {
  return Object.entries(csp)
    .map(([directive, sources]) => `${directive} ${sources}`)
    .join('; ');
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.includes('--write-overlay')) {
  const out = join(here, 'src-tauri', 'gen', 'tauri.csp.json');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify({ app: { security: { csp: effectiveCsp() } } }, null, 2));
  console.log(`Wrote ${out}`);
}
