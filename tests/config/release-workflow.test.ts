// Release workflow (US-093-AC4, US-080-AC1) and the S0/S6 carried items: release builds go through the CSP
// overlay with the real relay URL, and refuse to build without an https VITE_RELAY_URL.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { repo } from './helpers.ts';

const FILE = join(repo, '.github/workflows/release.yml');

interface Step {
  name?: string;
  id?: string;
  uses?: string;
  run?: string;
  'working-directory'?: string;
  with?: Record<string, unknown>;
  env?: Record<string, unknown>;
}
interface Job {
  name?: string;
  'runs-on': string;
  needs?: string | string[];
  env?: Record<string, unknown>;
  steps: Step[];
}
interface Workflow {
  on: Record<string, { inputs?: Record<string, { required?: boolean; type?: string }> } | null>;
  permissions?: Record<string, string>;
  concurrency?: { group?: string; 'cancel-in-progress'?: boolean };
  env?: Record<string, unknown>;
  jobs: Record<string, Job>;
}

const raw = () => readFileSync(FILE, 'utf8');
const load = () => parse(raw()) as Workflow;
const envOf = (wf: Workflow, job: Job, step?: Step) => ({ ...wf.env, ...job.env, ...step?.env });
const needsOf = (job: Job) => (job.needs === undefined ? [] : Array.isArray(job.needs) ? job.needs : [job.needs]);

function jobOn(wf: Workflow, os: RegExp): [string, Job] {
  const hits = Object.entries(wf.jobs).filter(([, j]) => os.test(j['runs-on']));
  expect(hits, `one ${os} job`).toHaveLength(1);
  return hits[0]!;
}
function tauriAction(job: Job): Step {
  const s = job.steps.find((st) => st.uses?.startsWith('tauri-apps/tauri-action@'));
  if (!s) throw new Error('no tauri-action step');
  return s;
}
function stepNamed(job: Job, name: RegExp): Step {
  const s = job.steps.find((st) => name.test(st.name ?? ''));
  if (!s?.run) throw new Error(`no step named ${name}`);
  return s;
}
/** Every job that must succeed before `name` runs, transitively. */
function ancestors(wf: Workflow, name: string, seen = new Set<string>()): Set<string> {
  for (const n of needsOf(wf.jobs[name]!)) if (!seen.has(n)) ancestors(wf, n, seen.add(n));
  return seen;
}
/** Runs a workflow step's script with bash, the way a GitHub runner does (`bash -e {0}`). */
function runStep(step: Step, env: Record<string, string>, cwd = repo): { code: number; out: string } {
  const r = spawnSync('bash', ['-e', '-c', step.run!], { cwd, encoding: 'utf8', env: { PATH: process.env.PATH ?? '', ...env } });
  return { code: r.status ?? -1, out: `${r.stdout}${r.stderr}` };
}

describe('US-093-AC4 Release workflow', () => {
  it('US-093-AC4: exists and runs only on manual dispatch, with a required version input', () => {
    expect(existsSync(FILE)).toBe(true);
    const wf = load();
    expect(Object.keys(wf.on)).toEqual(['workflow_dispatch']);
    const input = wf.on.workflow_dispatch?.inputs?.version;
    expect(input?.required).toBe(true);
    expect(input?.type).toBe('string');
  });

  it('US-093-AC4: may write releases (contents: write) and never runs two releases at once or cancels one', () => {
    const wf = load();
    expect(wf.permissions).toEqual({ contents: 'write' });
    expect(wf.concurrency?.['cancel-in-progress']).toBe(false);
  });

  it('US-093-AC4: the version check passes only when the input equals apps/desktop/package.json and is plain MAJOR.MINOR.PATCH', () => {
    const wf = load();
    const [, check] = Object.entries(wf.jobs).find(([n]) => n === 'check')!;
    const step = stepNamed(check, /version/i);
    expect(step.env?.INPUT_VERSION).toBe('${{ inputs.version }}');
    const pkg = JSON.parse(readFileSync(join(repo, 'apps/desktop/package.json'), 'utf8')).version as string;
    expect(runStep(step, { INPUT_VERSION: pkg }).code, 'matching version').toBe(0);
    for (const bad of ['', `${pkg}-rc.1`, `v${pkg}`, '9.9.9']) {
      const r = runStep(step, { INPUT_VERSION: bad });
      expect(r.code, `input "${bad}"`).not.toBe(0);
      expect(r.out).toMatch(/::error::/);
    }
  });

  it('US-093-AC4: macOS universal and Windows jobs both run after the checks, Windows after macOS (one draft, one latest.json)', () => {
    const wf = load();
    const [mac] = jobOn(wf, /^macos/);
    const [win] = jobOn(wf, /^windows/);
    expect(ancestors(wf, mac)).toContain('check');
    expect(needsOf(wf.jobs[win]!)).toContain(mac);
    expect(ancestors(wf, win)).toContain('check');
  });

  it('US-093-AC4: tauri-action tags v<version> from apps/desktop/package.json and uploads to a draft release with latest.json', () => {
    const wf = load();
    for (const os of [/^macos/, /^windows/]) {
      const [, job] = jobOn(wf, os);
      const t = tauriAction(job).with ?? {};
      expect(t.projectPath, String(os)).toBe('apps/desktop');
      // __VERSION__ is tauri-action's placeholder for the app version, which tauri.conf.json reads from ../package.json.
      expect(t.tagName, String(os)).toBe('v__VERSION__');
      expect(String(t.releaseName), String(os)).toContain('v__VERSION__');
      expect(t.releaseDraft, String(os)).toBe(true);
      expect(t.prerelease ?? false, String(os)).toBe(false);
      expect(t.includeUpdaterJson, String(os)).toBe(true);
    }
    const conf = JSON.parse(readFileSync(join(repo, 'apps/desktop/src-tauri/tauri.conf.json'), 'utf8'));
    expect(conf.version).toBe('../package.json');
    expect(conf.bundle.createUpdaterArtifacts, 'the .sig files for latest.json').toBe(true);
  });

  it('US-093-AC4: macOS builds universal (both Rust targets) and Windows builds the NSIS installer only', () => {
    const wf = load();
    const [, mac] = jobOn(wf, /^macos/);
    expect(String(tauriAction(mac).with?.args)).toMatch(/--target universal-apple-darwin/);
    const rust = mac.steps.find((s) => s.uses?.startsWith('dtolnay/rust-toolchain'));
    expect(String(rust?.with?.targets)).toMatch(/aarch64-apple-darwin/);
    expect(String(rust?.with?.targets)).toMatch(/x86_64-apple-darwin/);
    const [, win] = jobOn(wf, /^windows/);
    expect(String(tauriAction(win).with?.args)).toMatch(/--bundles nsis(\s|$)/);
    expect(tauriAction(win).with?.updaterJsonPreferNsis).toBe(true);
  });

  it('US-093-AC4: the updater signing secrets and the relay variable are referenced by name only, and nothing else secret is used', () => {
    const text = raw();
    const secrets = new Set([...text.matchAll(/secrets\.([A-Z0-9_]+)/g)].map((m) => m[1]));
    expect([...secrets].sort()).toEqual(['GITHUB_TOKEN', 'TAURI_SIGNING_PRIVATE_KEY', 'TAURI_SIGNING_PRIVATE_KEY_PASSWORD']);
    const vars = new Set([...text.matchAll(/vars\.([A-Z0-9_]+)/g)].map((m) => m[1]));
    expect([...vars]).toEqual(['VITE_RELAY_URL']);
    const wf = load();
    for (const os of [/^macos/, /^windows/]) {
      const [, job] = jobOn(wf, os);
      const env = envOf(wf, job, tauriAction(job));
      expect(env.TAURI_SIGNING_PRIVATE_KEY).toBe('${{ secrets.TAURI_SIGNING_PRIVATE_KEY }}');
      expect(env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD).toBe('${{ secrets.TAURI_SIGNING_PRIVATE_KEY_PASSWORD }}');
      expect(env.GITHUB_TOKEN).toBe('${{ secrets.GITHUB_TOKEN }}');
    }
    // No key material in the file: no minisign comment line, no long base64 blob.
    expect(text).not.toMatch(/untrusted comment|minisign|[A-Za-z0-9+/=]{60,}/);
  });

  it('US-093-AC4: a release build never enables the display diagnostics screen', () => {
    expect(raw()).not.toMatch(/VITE_DIAGNOSTICS/);
  });
});

describe('US-080-AC1 macOS ad-hoc signature check in the release', () => {
  it('US-080-AC1: the macOS job builds ad-hoc signed, then fails unless codesign -dv reports Signature=adhoc', () => {
    const wf = load();
    const [, mac] = jobOn(wf, /^macos/);
    const build = tauriAction(mac);
    expect(envOf(wf, mac, build).APPLE_SIGNING_IDENTITY).toBe('-');
    const checkIdx = mac.steps.findIndex((s) => /codesign -dv/.test(s.run ?? ''));
    expect(checkIdx).toBeGreaterThan(mac.steps.indexOf(build));
    const check = mac.steps[checkIdx]!.run!;
    expect(check).toMatch(/set -euo pipefail/);
    expect(check).toMatch(/grep -q ['"]?Signature=adhoc/);
    expect(check).toContain('target/universal-apple-darwin/release/bundle/macos/Ask & Feedback.app');
  });

  it('US-080-AC1: the check script fails on a developer-signed or unsigned report and passes on an ad-hoc one', () => {
    const wf = load();
    const [, mac] = jobOn(wf, /^macos/);
    const check = mac.steps.find((s) => /codesign -dv/.test(s.run ?? ''))!;
    // Stand-in `codesign` on PATH that prints what the real one would print to stderr.
    const fake = (report: string) => {
      const dir = spawnSync('mktemp', ['-d'], { encoding: 'utf8' }).stdout.trim();
      spawnSync('bash', ['-c', `printf '#!/bin/sh\\necho "%s" >&2\\n' "${report}" > ${dir}/codesign && chmod +x ${dir}/codesign`]);
      return `${dir}:${process.env.PATH}`;
    };
    // The step writes codesign.txt into its working directory: run it in a throwaway one, not the repo.
    const cwd = mkdtempSync(join(tmpdir(), 'codesign-'));
    expect(runStep(check, { PATH: fake('Signature=adhoc') }, cwd).code).toBe(0);
    expect(runStep(check, { PATH: fake('Authority=Developer ID Application') }, cwd).code).not.toBe(0);
    expect(runStep(check, { PATH: fake('code object is not signed at all') }, cwd).code).not.toBe(0);
  });
});

describe('Release builds use the real relay URL (S0 and S6 carried items)', () => {
  it('both builds write the CSP overlay with VITE_RELAY_URL before building and pass it to the Tauri CLI', () => {
    const wf = load();
    expect(wf.env?.VITE_RELAY_URL).toBe('${{ vars.VITE_RELAY_URL }}');
    for (const os of [/^macos/, /^windows/]) {
      const [, job] = jobOn(wf, os);
      const build = tauriAction(job);
      const overlay = job.steps.findIndex((s) => /node csp\.mjs --write-overlay/.test(s.run ?? ''));
      expect(overlay, String(os)).toBeGreaterThanOrEqual(0);
      expect(job.steps[overlay]!['working-directory'], String(os)).toBe('apps/desktop');
      expect(overlay, String(os)).toBeLessThan(job.steps.indexOf(build));
      expect(String(build.with?.args), String(os)).toMatch(/--config src-tauri\/gen\/tauri\.csp\.json/);
      // Same overlay path as `npm run tauri:build`.
      const pkg = JSON.parse(readFileSync(join(repo, 'apps/desktop/package.json'), 'utf8'));
      expect(pkg.scripts['tauri:build']).toContain('node csp.mjs --write-overlay');
      expect(pkg.scripts['tauri:build']).toContain('--config src-tauri/gen/tauri.csp.json');
    }
  });

  it('the release refuses to build without an https VITE_RELAY_URL: missing, empty, http and localhost fail loudly; https passes', () => {
    const wf = load();
    const [, check] = Object.entries(wf.jobs).find(([n]) => n === 'check')!;
    const guard = stepNamed(check, /relay URL/i);
    for (const bad of [undefined, '', 'http://localhost:8787', 'http://askfeedback.example.workers.dev', 'https://localhost:8787', 'https://127.0.0.1:8787', 'ftp://x', 'https://']) {
      const r = runStep(guard, bad === undefined ? {} : { VITE_RELAY_URL: bad });
      expect(r.code, `VITE_RELAY_URL=${String(bad)}`).not.toBe(0);
      expect(r.out, `VITE_RELAY_URL=${String(bad)}`).toMatch(/::error::.*VITE_RELAY_URL/);
    }
    expect(runStep(guard, { VITE_RELAY_URL: 'https://askfeedback.example.workers.dev' }).code).toBe(0);
    // Both build jobs depend on the check job, so a failed guard builds nothing.
    for (const os of [/^macos/, /^windows/]) expect(ancestors(wf, jobOn(wf, os)[0])).toContain('check');
  });
});
