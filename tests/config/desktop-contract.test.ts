import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { npm, plantedDir, repo, runScan } from './helpers.ts';

const tauriConf = () => JSON.parse(readFileSync(join(repo, 'apps/desktop/src-tauri/tauri.conf.json'), 'utf8'));
const cargoToml = () => readFileSync(join(repo, 'apps/desktop/src-tauri/Cargo.toml'), 'utf8');

describe('US-084 desktop runtime contract', () => {
  it('US-084-AC2: desktop browserslist is safari >= 15.0, edge >= 120', () => {
    const pkg = JSON.parse(readFileSync(join(repo, 'apps/desktop/package.json'), 'utf8'));
    expect(pkg.browserslist).toEqual(['safari >= 15.0', 'edge >= 120']);
  });

  it('US-084-AC2: the baseline bans structuredClone for the desktop and the scan names it', () => {
    const baseline = JSON.parse(readFileSync(join(repo, 'scripts/api-baseline.json'), 'utf8'));
    expect(baseline.desktop.browserslist).toBe('safari >= 15.0, edge >= 120');
    expect(baseline.desktop.banned.map((b: { api: string }) => b.api)).toContain('structuredClone');
    const r = runScan(['--target', 'desktop', '--dir', plantedDir('export const c = structuredClone({ a: 1 });')]);
    expect(r.code).toBe(1);
    expect(r.out).toContain('desktop: structuredClone');
  });

  it('US-084-AC3: tauri.conf.json carries a strict CSP (no inline or eval scripts, no wildcard)', () => {
    const csp = tauriConf().app.security.csp as Record<string, string>;
    expect(typeof csp).toBe('object');
    expect(csp['default-src']).toBe("'self'");
    expect(csp['script-src']).toBe("'self'");
    expect(csp['object-src']).toBe("'none'");
    expect(csp['font-src']).toBe("'self'");
    expect(csp['connect-src']).toContain('ipc:');
    expect(csp['connect-src']).toContain('http://localhost:8787');
    for (const value of Object.values(csp)) {
      expect(value).not.toMatch(/unsafe-inline|unsafe-eval|\*|fonts\.googleapis|fonts\.gstatic/);
    }
  });

  it('US-084-AC3: the effective CSP takes connect-src from VITE_RELAY_URL, default http://localhost:8787', async () => {
    const { effectiveCsp, serializeCsp } = await import('../../apps/desktop/csp.mjs');
    const conf = tauriConf().app.security.csp;
    expect(effectiveCsp('http://localhost:8787')).toEqual(conf);
    const prod = effectiveCsp('https://askfeedback.example.workers.dev/some/path');
    expect(prod['connect-src']).toContain('https://askfeedback.example.workers.dev');
    expect(prod['connect-src']).not.toContain('localhost:8787');
    expect(prod['script-src']).toBe(conf['script-src']);
    expect(serializeCsp(conf)).toMatch(/^default-src 'self'; /);
    expect(() => effectiveCsp('not a url')).toThrow();
  });

  it('US-084-AC3: the vite preview server sends that CSP as a header', async () => {
    const { effectiveCsp, serializeCsp } = await import('../../apps/desktop/csp.mjs');
    const mod = await import('../../apps/desktop/vite.config.ts');
    const factory = mod.default as (env: { mode: string; command: string }) => { preview?: { headers?: Record<string, string>; port?: number } };
    const config = factory({ mode: 'production', command: 'serve' });
    expect(config.preview?.port).toBe(4173);
    expect(config.preview?.headers?.['Content-Security-Policy']).toBe(serializeCsp(effectiveCsp()));
  });

  describe('real production build', () => {
    beforeAll(() => npm(['run', 'build:desktop']), 180_000);

    it('US-084-AC2: the scan of the desktop production build passes', () => {
      const r = runScan(['--target', 'desktop']);
      expect(r.out).toContain('desktop OK');
      expect(r.code).toBe(0);
    });

    it('US-084-AC3: the production index.html has no inline script or style', () => {
      const html = readFileSync(join(repo, 'apps/desktop/dist/index.html'), 'utf8');
      expect(html).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
      expect(html).not.toMatch(/<style[\s>]/);
      expect(html).not.toMatch(/ style="/);
    });
  });
});

describe('Tauri app config (S0 scaffold)', () => {
  it('identifier, product name and main window sizes', () => {
    const conf = tauriConf();
    expect(conf.identifier).toBe('org.askfeedback.desktop');
    expect(conf.productName).toBe('Ask & Feedback');
    const main = conf.app.windows.find((w: { label: string }) => w.label === 'main');
    expect(main).toMatchObject({ width: 1280, height: 800, minWidth: 1024, minHeight: 640 });
  });

  it('Tauri >= 2.12 is pinned for @tauri-apps/api and the tauri crate', () => {
    const pkg = JSON.parse(readFileSync(join(repo, 'apps/desktop/package.json'), 'utf8'));
    const [maj, min] = String(pkg.dependencies['@tauri-apps/api']).split('.').map(Number);
    expect(maj).toBe(2);
    expect(min).toBeGreaterThanOrEqual(12);
    const m = /^tauri\s*=\s*\{\s*version\s*=\s*"=?2\.(\d+)/m.exec(cargoToml());
    expect(m, 'tauri crate dependency').not.toBeNull();
    expect(Number(m![1])).toBeGreaterThanOrEqual(12);
  });

  it('capabilities/default.json grants the main window core defaults, clipboard write (S6: Copy key) and opening Google spreadsheet links only (S8: US-031-AC3)', () => {
    const cap = JSON.parse(readFileSync(join(repo, 'apps/desktop/src-tauri/capabilities/default.json'), 'utf8'));
    expect(cap.windows).toEqual(['main']);
    expect(cap.permissions).toEqual([
      'core:default',
      'clipboard-manager:allow-write-text',
      { identifier: 'opener:allow-open-url', allow: [{ url: 'https://docs.google.com/spreadsheets/*' }] },
    ]);
  });

  it('fonts are bundled from @fontsource, never fetched from Google', () => {
    const pkg = JSON.parse(readFileSync(join(repo, 'apps/desktop/package.json'), 'utf8'));
    expect(pkg.dependencies['@fontsource/dm-sans']).toBeDefined();
    expect(pkg.dependencies['@fontsource/libre-baskerville']).toBeDefined();
    const main = readFileSync(join(repo, 'apps/desktop/src/main.tsx'), 'utf8');
    expect(main).toMatch(/@fontsource\/dm-sans/);
    expect(main).toMatch(/@fontsource\/libre-baskerville/);
  });
});
