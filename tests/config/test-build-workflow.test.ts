import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { repo } from './helpers.ts';

const FILE = join(repo, '.github/workflows/test-build.yml');

interface Step {
  name?: string;
  uses?: string;
  run?: string;
  with?: Record<string, unknown>;
  env?: Record<string, unknown>;
}
interface Job {
  'runs-on': string;
  env?: Record<string, unknown>;
  steps: Step[];
}

const load = () => parse(readFileSync(FILE, 'utf8')) as { on: unknown; env?: Record<string, unknown>; jobs: Record<string, Job> };
const envOf = (wf: ReturnType<typeof load>, job: Job, step?: Step) => ({ ...wf.env, ...job.env, ...step?.env });
const runs = (job: Job) => job.steps.map((s) => s.run ?? '').join('\n');
const findJob = (wf: ReturnType<typeof load>, os: RegExp) => {
  const hits = Object.values(wf.jobs).filter((j) => os.test(j['runs-on']));
  expect(hits, `one ${os} job`).toHaveLength(1);
  const job = hits[0];
  if (!job) throw new Error(`no ${os} job`);
  return job;
};
const buildStep = (job: Job) => {
  const s = job.steps.find((st) => /tauri:build/.test(st.run ?? ''));
  if (!s) throw new Error('no tauri:build step');
  return s;
};

describe('US-093-AC6 Test build workflow', () => {
  it('US-093-AC6: exists and runs only on manual dispatch', () => {
    expect(existsSync(FILE)).toBe(true);
    const wf = load();
    expect(Object.keys(wf.on as object)).toEqual(['workflow_dispatch']);
  });

  it('US-093-AC6: has exactly a macOS job and a Windows job', () => {
    const wf = load();
    const oses = Object.values(wf.jobs).map((j) => j['runs-on']);
    expect(oses.sort()).toEqual(['macos-latest', 'windows-latest']);
  });

  it('US-093-AC6: macOS builds universal, ad-hoc signed, then fails unless codesign -dv reports Signature=adhoc', () => {
    const wf = load();
    const mac = findJob(wf, /^macos/);
    const build = buildStep(mac);
    expect(build.run).toMatch(/--target universal-apple-darwin/);
    expect(envOf(wf, mac, build).APPLE_SIGNING_IDENTITY).toBe('-');
    const rust = mac.steps.find((s) => s.uses?.startsWith('dtolnay/rust-toolchain'));
    expect(String(rust?.with?.targets)).toMatch(/aarch64-apple-darwin/);
    expect(String(rust?.with?.targets)).toMatch(/x86_64-apple-darwin/);
    const checkIdx = mac.steps.findIndex((s) => /codesign -dv/.test(s.run ?? ''));
    expect(checkIdx).toBeGreaterThan(mac.steps.indexOf(build));
    const check = mac.steps[checkIdx]?.run ?? '';
    expect(check).toMatch(/grep -q ['"]?Signature=adhoc/);
    expect(check).toMatch(/set -euo pipefail|set -e/);
  });

  it('US-093-AC6: Windows builds the NSIS installer', () => {
    const wf = load();
    const win = findJob(wf, /^windows/);
    expect(buildStep(win).run).toMatch(/--bundles nsis/);
  });

  it('US-093-AC6: both builds enable the diagnostics screen with VITE_DIAGNOSTICS=1', () => {
    const wf = load();
    for (const os of [/^macos/, /^windows/]) {
      const job = findJob(wf, os);
      expect(envOf(wf, job, buildStep(job)).VITE_DIAGNOSTICS, String(os)).toBe('1');
    }
  });

  it('US-093-AC6: both builds take VITE_RELAY_URL from the repository variable (empty when unset falls back to the default)', () => {
    const wf = load();
    for (const os of [/^macos/, /^windows/]) {
      const job = findJob(wf, os);
      expect(envOf(wf, job, buildStep(job)).VITE_RELAY_URL, String(os)).toBe('${{ vars.VITE_RELAY_URL }}');
    }
    const csp = readFileSync(join(repo, 'apps/desktop/csp.mjs'), 'utf8');
    expect(csp).toMatch(/process\.env\.VITE_RELAY_URL \|\| DEFAULT_RELAY_URL/);
  });

  it('US-093-AC6: uploads artifacts askfeedback-macos-test and askfeedback-windows-test, failing if nothing was built', () => {
    const wf = load();
    const upload = (job: Job) => job.steps.find((s) => s.uses?.startsWith('actions/upload-artifact'));
    const mac = upload(findJob(wf, /^macos/));
    const win = upload(findJob(wf, /^windows/));
    expect(mac?.with?.name).toBe('askfeedback-macos-test');
    expect(win?.with?.name).toBe('askfeedback-windows-test');
    expect(mac?.with?.['if-no-files-found']).toBe('error');
    expect(win?.with?.['if-no-files-found']).toBe('error');
    expect(String(win?.with?.path)).toMatch(/bundle\/nsis\/.*-setup\.exe/);
    expect(String(mac?.with?.path)).toMatch(/\.zip|\.dmg/);
    expect(runs(findJob(wf, /^macos/))).toMatch(/ditto -c -k --keepParent/);
  });

  it('US-093-AC6: installs with npm ci on Node 22', () => {
    const wf = load();
    for (const job of Object.values(wf.jobs)) {
      const node = job.steps.find((s) => s.uses?.startsWith('actions/setup-node'));
      expect(String(node?.with?.['node-version'])).toBe('22');
      expect(runs(job)).toMatch(/npm ci/);
    }
  });
});
