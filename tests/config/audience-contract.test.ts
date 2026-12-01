import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { npm, plantedDir, repo, runScan } from './helpers.ts';

const AUDIENCE_APIS: Record<string, string> = {
  'crypto.randomUUID': 'export const id = crypto.randomUUID();',
  structuredClone: 'export const copy = structuredClone({ a: 1 });',
  'Array.prototype.at': 'export const last = [1, 2, 3].at(-1);',
  'Object.hasOwn': 'export const has = Object.hasOwn({ a: 1 }, "a");',
};

describe('US-085 phone runtime contract', () => {
  it('US-085-AC1: audience browserslist is ios_saf >= 15.0, and_chr >= 109, chrome >= 109', () => {
    const pkg = JSON.parse(readFileSync(join(repo, 'apps/relay/audience/package.json'), 'utf8'));
    expect(pkg.browserslist).toEqual(['ios_saf >= 15.0', 'and_chr >= 109', 'chrome >= 109']);
  });

  it('US-085-AC1: the API baseline bans the four Safari 15.4 APIs for the phone', () => {
    const baseline = JSON.parse(readFileSync(join(repo, 'scripts/api-baseline.json'), 'utf8'));
    expect(baseline.audience.browserslist).toBe('ios_saf >= 15.0, and_chr >= 109, chrome >= 109');
    expect(baseline.audience.banned.map((b: { api: string }) => b.api).sort()).toEqual(Object.keys(AUDIENCE_APIS).sort());
  });

  for (const [api, code] of Object.entries(AUDIENCE_APIS)) {
    it(`US-085-AC1: the scan fails on ${api} and names it`, () => {
      const r = runScan(['--target', 'audience', '--dir', plantedDir(code)]);
      expect(r.code).toBe(1);
      expect(r.out).toContain(`audience: ${api}`);
    });
  }

  it('US-085-AC1: computed and aliased forms are caught too', () => {
    const r = runScan(['--target', 'audience', '--dir', plantedDir('const c = self.crypto; export const a = c["randomUUID"](); export const b = globalThis.structuredClone;')]);
    expect(r.code).toBe(1);
    expect(r.out).toContain('audience: crypto.randomUUID');
    expect(r.out).toContain('audience: structuredClone');
  });

  it('US-085-AC1: the scan passes clean code (a property named "at" that is not called, getRandomValues)', () => {
    const r = runScan(['--target', 'audience', '--dir', plantedDir('export const o = { at: 1 }; export const x = o.at; crypto.getRandomValues(new Uint8Array(4));')]);
    expect(r.out).toContain('audience OK');
    expect(r.code).toBe(0);
  });

  it('US-085-AC1: an empty or missing build directory fails instead of passing', () => {
    const r = runScan(['--target', 'audience', '--dir', join(repo, 'does-not-exist')]);
    expect(r.code).toBe(1);
  });

  describe('real production build', () => {
    beforeAll(() => npm(['run', 'build:audience']), 120_000);

    it('US-085-AC1: the scan of the audience production build passes', () => {
      const r = runScan(['--target', 'audience']);
      expect(r.out).toContain('audience OK');
      expect(r.code).toBe(0);
    });

    it('US-085-AC2: the audience Vite build target is ["safari15", "chrome109"]', async () => {
      const mod = await import('../../apps/relay/audience/vite.config.ts');
      const config = mod.default as { build?: { target?: unknown } };
      expect(config.build?.target).toEqual(['safari15', 'chrome109']);
    });

    it('US-085-AC2: the build lands in the relay static assets directory', () => {
      const wrangler = readFileSync(join(repo, 'apps/relay/wrangler.jsonc'), 'utf8');
      expect(wrangler).toMatch(/"directory":\s*"\.\/dist\/public"/);
      expect(existsSync(join(repo, 'apps/relay/dist/public/index.html'))).toBe(true);
    });
  });
});
