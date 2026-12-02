import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { repo } from './helpers.ts';

// Found at cutover (Test build run 46811495431): both regressions only show on a real
// Windows or macOS runner, so these checks guard them on Linux CI.

const SKIP = new Set(['node_modules', '.git', 'target', 'dist', '.wrangler', 'test-results', 'playwright-report']);
const CONFIG = /^(vite|vitest)(\.[\w-]+)?\.config\.(ts|mts|cts|js|mjs|cjs)$/;

function configFiles(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) configFiles(p, out);
    else if (CONFIG.test(e.name)) out.push(p);
  }
  return out;
}

describe('US-093-AC6 builds work on the Windows and macOS runners', () => {
  it('US-093-AC6: no Vite or Vitest config derives a path from URL.pathname ("/D:/..." on Windows); fileURLToPath is used instead', () => {
    const files = configFiles(repo);
    expect(files.map((f) => relative(repo, f)).sort()).toEqual(
      expect.arrayContaining([
        'apps/desktop/vite.config.ts',
        'apps/desktop/vitest.config.ts',
        'packages/shared/vitest.config.ts',
        'tests/config/vitest.config.ts',
      ]),
    );
    const offenders = files
      .filter((f) => /import\.meta\.url\s*\)\s*\.pathname|\.pathname\b/.test(readFileSync(f, 'utf8')))
      .map((f) => relative(repo, f));
    expect(offenders, 'use fileURLToPath(new URL(".", import.meta.url)) from node:url').toEqual([]);
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      if (/import\.meta\.url/.test(src)) expect(src, relative(repo, f)).toMatch(/fileURLToPath/);
    }
  });

  it('US-093-AC6: every workflow step that runs tauri:build or tauri-action passes both updater signing secrets', () => {
    type Step = { name?: string; uses?: string; run?: string; env?: Record<string, unknown> };
    type Job = { env?: Record<string, unknown>; steps?: Step[] };
    type Workflow = { env?: Record<string, unknown>; jobs: Record<string, Job> };
    const dir = join(repo, '.github/workflows');
    const builds: string[] = [];
    for (const file of readdirSync(dir).filter((f) => /\.ya?ml$/.test(f))) {
      const wf = parse(readFileSync(join(dir, file), 'utf8')) as Workflow;
      for (const [id, job] of Object.entries(wf.jobs)) {
        for (const step of job.steps ?? []) {
          if (!/tauri:build/.test(step.run ?? '') && !step.uses?.startsWith('tauri-apps/tauri-action')) continue;
          const where = `${file} › ${id} › ${step.name ?? step.uses ?? step.run}`;
          builds.push(where);
          const env = { ...wf.env, ...job.env, ...step.env };
          expect(env.TAURI_SIGNING_PRIVATE_KEY, where).toBe('${{ secrets.TAURI_SIGNING_PRIVATE_KEY }}');
          expect(env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD, where).toBe('${{ secrets.TAURI_SIGNING_PRIVATE_KEY_PASSWORD }}');
        }
      }
    }
    // test-build.yml (macOS, Windows) and release.yml (macOS, Windows) at least.
    expect(builds.length).toBeGreaterThanOrEqual(4);
  });
});
