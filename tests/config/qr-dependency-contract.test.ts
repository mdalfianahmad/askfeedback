import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { plantedDir, repo, runScan } from './helpers.ts';

// TESTING.md section 5: a new runtime dependency is checked against the target-environment
// contract before use. `qrcode` ships in the desktop bundle; `jsqr` is test-only.
describe('S1 dependency contract: qrcode in the desktop webviews', () => {
  it('qrcode source uses no API missing from safari >= 15.0 or edge >= 120', () => {
    const r = runScan(['--target', 'desktop', '--dir', join(repo, 'node_modules/qrcode/lib')]);
    expect(r.out).toContain('desktop OK');
    expect(r.code).toBe(0);
  });

  it('the same scan fails when a banned API is present (so the pass above means something)', () => {
    const r = runScan(['--target', 'desktop', '--dir', plantedDir('export const c = structuredClone({ a: 1 });')]);
    expect(r.code).toBe(1);
  });
});
