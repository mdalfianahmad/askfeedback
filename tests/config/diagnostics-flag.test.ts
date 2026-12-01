import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { repo } from './helpers.ts';

const desktop = join(repo, 'apps/desktop');
const MARKER = 'Display diagnostics';

/** Builds the desktop front end into a temp dir; `flag` sets VITE_DIAGNOSTICS. Returns all built JS. */
function build(flag: string | undefined): string {
  const out = mkdtempSync(join(tmpdir(), 'desktop-build-'));
  const env = { ...process.env };
  // a real release build: not vitest's NODE_ENV=test, and no flag unless asked
  delete env.VITE_DIAGNOSTICS;
  delete env.NODE_ENV;
  if (flag !== undefined) env.VITE_DIAGNOSTICS = flag;
  const r = spawnSync('npx', ['vite', 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'error'], {
    cwd: desktop,
    env,
    encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error(`vite build failed:\n${r.stdout}\n${r.stderr}`);
  const assets = join(out, 'assets');
  return readdirSync(assets)
    .filter((f) => f.endsWith('.js'))
    .map((f) => readFileSync(join(assets, f), 'utf8'))
    .join('\n');
}

let release = '';
let diagnostics = '';
let notOne = '';

beforeAll(() => {
  release = build(undefined);
  diagnostics = build('1');
  notOne = build('true');
}, 180_000);

describe('US-093-AC6 the diagnostics screen exists only in diagnostics builds', () => {
  it('US-093-AC6: a release-configuration build (no flag) contains no /dev/display screen', () => {
    expect(release.length).toBeGreaterThan(1000);
    expect(release.includes(MARKER), MARKER).toBe(false);
    expect(release.includes('/dev/display'), '/dev/display').toBe(false);
  });

  it('US-093-AC6: VITE_DIAGNOSTICS=1 compiles the screen in', () => {
    expect(diagnostics.includes(MARKER), MARKER).toBe(true);
    expect(diagnostics.includes('/dev/display'), '/dev/display').toBe(true);
  });

  it('US-093-AC6: only the exact value 1 enables it', () => {
    expect(notOne.includes(MARKER), MARKER).toBe(false);
  });

  it('US-093-AC6: no release path sets the flag (CI, Release workflow, npm scripts, env example, Tauri config)', () => {
    const wfDir = join(repo, '.github/workflows');
    for (const f of readdirSync(wfDir).filter((n) => n !== 'test-build.yml')) {
      expect(readFileSync(join(wfDir, f), 'utf8'), f).not.toMatch(/VITE_DIAGNOSTICS/);
    }
    const pkg = JSON.parse(readFileSync(join(desktop, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(JSON.stringify(pkg.scripts)).not.toMatch(/VITE_DIAGNOSTICS/);
    const root = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(JSON.stringify(root.scripts)).not.toMatch(/VITE_DIAGNOSTICS/);
    expect(readFileSync(join(desktop, '.env.example'), 'utf8')).not.toMatch(/VITE_DIAGNOSTICS/);
    for (const f of ['.env', '.env.production', '.env.local', '.env.production.local']) {
      if (existsSync(join(desktop, f))) expect(readFileSync(join(desktop, f), 'utf8'), f).not.toMatch(/VITE_DIAGNOSTICS/);
    }
    expect(readFileSync(join(desktop, 'src-tauri/tauri.conf.json'), 'utf8')).not.toMatch(/VITE_DIAGNOSTICS/);
    // the Test build sets it on its own jobs, not on a release
    const testBuild = parse(readFileSync(join(wfDir, 'test-build.yml'), 'utf8')) as { on: object };
    expect(Object.keys(testBuild.on)).toEqual(['workflow_dispatch']);
  });
});
