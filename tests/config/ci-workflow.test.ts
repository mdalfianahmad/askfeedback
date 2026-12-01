import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const repo = join(import.meta.dirname, '..', '..');
const CI = join(repo, '.github', 'workflows', 'ci.yml');

interface Step {
  run?: string;
  uses?: string;
}
interface Job {
  'runs-on'?: unknown;
  strategy?: unknown;
  steps?: Step[];
  'continue-on-error'?: boolean;
}
interface Workflow {
  on: Record<string, { branches?: string[]; 'paths-ignore'?: string[]; paths?: string[] } | null>;
  concurrency?: { group?: string; 'cancel-in-progress'?: boolean };
  jobs: Record<string, Job>;
}

function load(): Workflow {
  expect(existsSync(CI), '.github/workflows/ci.yml exists').toBe(true);
  return parse(readFileSync(CI, 'utf8')) as Workflow;
}

const runs = (job: Job) => (job.steps ?? []).map((s) => s.run ?? '').join('\n');
const jobRunning = (wf: Workflow, ...commands: string[]) =>
  Object.entries(wf.jobs).filter(([, j]) => commands.every((c) => runs(j).includes(c)));

describe('US-093 CI pipeline', () => {
  it('US-093-AC1: runs on pull requests and on pushes to main only', () => {
    const wf = load();
    expect(Object.keys(wf.on).sort()).toEqual(['pull_request', 'push']);
    expect(wf.on.push?.branches).toEqual(['main']);
    expect(wf.on.pull_request?.branches ?? []).toEqual([]);
  });

  it('US-093-AC1: Markdown-only changes are ignored on both triggers, and nothing else is', () => {
    const wf = load();
    for (const trigger of ['pull_request', 'push']) {
      expect(wf.on[trigger]?.['paths-ignore'], trigger).toEqual(['**/*.md']);
      expect(wf.on[trigger]?.paths, `${trigger} has no paths allow-list`).toBeUndefined();
    }
  });

  it('US-093-AC1: newer runs on the same branch cancel older ones', () => {
    const wf = load();
    expect(wf.concurrency?.['cancel-in-progress']).toBe(true);
    expect(wf.concurrency?.group).toContain('${{ github.workflow }}');
    expect(wf.concurrency?.group).toContain('${{ github.head_ref || github.ref }}');
  });

  it('US-093-AC2: every job runs on ubuntu-latest, with no OS matrix', () => {
    const wf = load();
    const jobs = Object.entries(wf.jobs);
    expect(jobs.length).toBeGreaterThan(0);
    for (const [name, job] of jobs) {
      expect(job['runs-on'], name).toBe('ubuntu-latest');
      expect(JSON.stringify(job.strategy ?? {}), name).not.toMatch(/macos|windows/i);
    }
    expect(readFileSync(CI, 'utf8')).not.toMatch(/macos|windows|\[skip ci\]/i);
  });

  it('US-093-AC2: has the lint and typecheck, unit, relay, Playwright, Rust logic and coverage jobs', () => {
    const wf = load();
    expect(jobRunning(wf, 'npm run lint', 'npm run typecheck'), 'lint + typecheck').toHaveLength(1);
    expect(jobRunning(wf, 'npm run test:shared', 'npm run test:desktop', 'npm run test:config'), 'unit').toHaveLength(1);
    expect(jobRunning(wf, 'npm run test:relay'), 'relay').toHaveLength(1);
    expect(jobRunning(wf, 'npm run test:e2e:audience', 'npm run test:e2e:desktop'), 'playwright').toHaveLength(1);
    expect(jobRunning(wf, 'cargo test -p display-logic'), 'rust logic').toHaveLength(1);
    expect(jobRunning(wf, 'npm run build', 'npm run scan:api'), 'build + API scan').toHaveLength(1);
    const coverage = jobRunning(wf, 'npm run coverage');
    expect(coverage, 'coverage').toHaveLength(1);
    expect(coverage[0]![1]['continue-on-error'], 'coverage report does not block').toBe(true);
    const step = (coverage[0]![1].steps ?? []).find((s) => s.run?.includes('npm run coverage')) as Step & { 'continue-on-error'?: boolean };
    expect(step['continue-on-error'], 'coverage step never turns the check red').toBe(true);
  });

  it('US-093-AC2: the coverage job also prints the --release report (manual checks recorded), and that step never blocks either', () => {
    const wf = load();
    const coverage = jobRunning(wf, 'npm run coverage');
    expect(coverage).toHaveLength(1);
    const steps = (coverage[0]![1].steps ?? []) as Array<Step & { 'continue-on-error'?: boolean }>;
    const release = steps.filter((s) => /npm run coverage -- --release$/.test(s.run?.trim() ?? ''));
    expect(release, 'one --release step').toHaveLength(1);
    expect(release[0]!['continue-on-error'], '--release report never turns the check red').toBe(true);
    // Every coverage step reports without blocking, including the plain one.
    for (const s of steps.filter((st) => st.run?.includes('coverage'))) expect(s['continue-on-error'], s.run).toBe(true);
  });

  it('US-093-AC2: Node 22, npm ci, and npm, Rust and Playwright caches', () => {
    const wf = load();
    const text = readFileSync(CI, 'utf8');
    for (const [name, job] of Object.entries(wf.jobs)) {
      const setupNode = (job.steps ?? []).find((s) => s.uses?.startsWith('actions/setup-node'));
      if (!setupNode) continue;
      expect(JSON.stringify(setupNode), name).toMatch(/"node-version":"?22/);
      expect(JSON.stringify(setupNode), name).toMatch(/"cache":"npm"/);
      expect(runs(job), name).toContain('npm ci');
    }
    expect(text).toMatch(/~\/\.cargo/);
    expect(text).toMatch(/ms-playwright/);
  });

  it('US-093-AC2: when the Playwright job fails it uploads the wrangler debug logs and the Playwright test results', () => {
    const wf = load();
    const matches = jobRunning(wf, 'npm run test:e2e:audience');
    expect(matches).toHaveLength(1);
    const [name, job] = matches[0]!;
    const steps: Array<Step & { if?: string; with?: { path?: string } }> = job.steps ?? [];
    const upload = steps.find((s) => s.uses?.startsWith('actions/upload-artifact'));
    expect(upload, `${name} has an upload-artifact step`).toBeDefined();
    expect(upload!.if).toBe('failure()');
    const paths = (upload!.with?.path ?? '').split('\n').map((p) => p.trim()).filter(Boolean);
    expect(paths).toContain('~/.config/.wrangler/logs');
    expect(paths).toContain('test-results');
    // The upload comes after the test steps, so a failing run has its evidence ready.
    expect(steps.indexOf(upload!)).toBeGreaterThan(steps.findIndex((s) => (s.run ?? '').includes('npm run test:e2e:audience')));
  });

  it('US-093-AC3: this test parses every workflow file the CI contract covers', () => {
    // The Release and Test build workflows arrive in S10 and S1 with their own tests.
    expect(existsSync(CI)).toBe(true);
    const wf = load();
    expect(typeof wf.jobs).toBe('object');
  });
});
