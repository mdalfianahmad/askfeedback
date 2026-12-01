import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const repo = join(import.meta.dirname, '..', '..');

export function runScan(args: string[]): { code: number; out: string } {
  const r = spawnSync(process.execPath, [join(repo, 'scripts', 'api_scan.mjs'), ...args], { cwd: repo, encoding: 'utf8' });
  return { code: r.status ?? -1, out: `${r.stdout}${r.stderr}` };
}

/** A throwaway "build output" directory holding one JS file. */
export function plantedDir(code: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'api-scan-'));
  writeFileSync(join(dir, 'index-planted.js'), code);
  return dir;
}

export function npm(args: string[]): void {
  const r = spawnSync('npm', args, { cwd: repo, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`npm ${args.join(' ')} failed:\n${r.stdout}\n${r.stderr}`);
}
