import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { repo } from './helpers.ts';

const jsonc = (p: string) =>
  JSON.parse(
    readFileSync(join(repo, p), 'utf8')
      .split('\n')
      .filter((l) => !/^\s*\/\//.test(l))
      .join('\n'),
  );

const SC11_VARS = ['ENVIRONMENT', 'GOOGLE_DRIVER', 'PUBLIC_BASE_URL', 'DRIVE_FOLDER_NAME'];
const SC11_SECRETS = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REFRESH_TOKEN', 'RATE_SALT'];

describe('relay scaffold config (S0)', () => {
  it('wrangler.jsonc: Worker askfeedback, D1 DB askfeedback with a real (UUID, non-placeholder) id, production vars', () => {
    const w = jsonc('apps/relay/wrangler.jsonc');
    expect(w.name).toBe('askfeedback');
    expect(w.d1_databases).toEqual([
      expect.objectContaining({ binding: 'DB', database_name: 'askfeedback', migrations_dir: 'migrations' }),
    ]);
    // Cutover set the real D1 id: a lowercase UUID, never the all-zero placeholder.
    const id = String(w.d1_databases[0].database_id);
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(id).not.toBe('00000000-0000-0000-0000-000000000000');
    expect(w.vars).toMatchObject({ ENVIRONMENT: 'production', GOOGLE_DRIVER: 'real' });
    expect(typeof w.vars.PUBLIC_BASE_URL).toBe('string');
    for (const secret of SC11_SECRETS) expect(w.vars[secret], `${secret} is never a var`).toBeUndefined();
  });

  it('wrangler.jsonc: audience assets with SPA fallback; the Worker runs first for /api/* and /__dev/*', () => {
    const w = jsonc('apps/relay/wrangler.jsonc');
    expect(w.assets).toMatchObject({
      directory: './dist/public',
      not_found_handling: 'single-page-application',
      run_worker_first: ['/api/*', '/__dev/*'],
    });
  });

  it('.dev.vars.example lists every SC-11 name, development values for vars, secrets left empty', () => {
    const lines = readFileSync(join(repo, 'apps/relay/.dev.vars.example'), 'utf8')
      .split('\n')
      .filter((l) => l && !l.startsWith('#'));
    const entries = Object.fromEntries(lines.map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
    expect(Object.keys(entries).sort()).toEqual([...SC11_VARS, ...SC11_SECRETS].sort());
    expect(entries.ENVIRONMENT).toBe('development');
    expect(entries.GOOGLE_DRIVER).toBe('fake');
    for (const secret of SC11_SECRETS) expect(entries[secret], secret).toBe('');
  });

  it('desktop .env.example names VITE_RELAY_URL with the local default', () => {
    const env = readFileSync(join(repo, 'apps/desktop/.env.example'), 'utf8');
    expect(env).toMatch(/^VITE_RELAY_URL=http:\/\/localhost:8787$/m);
  });

  it('dev:relay copies .dev.vars.example when .dev.vars is missing and never runs remote', () => {
    const script = readFileSync(join(repo, 'apps/relay/scripts/dev.mjs'), 'utf8');
    expect(script).toMatch(/existsSync\(devVars\)/);
    expect(script).toMatch(/copyFileSync\(join\(root, '\.dev\.vars\.example'\), devVars\)/);
    expect(script).toMatch(/'--local'/);
  });
});

describe('relay cron triggers (S4)', () => {
  it('US-089-AC1 / US-090-AC1: wrangler.jsonc runs the every-minute cron, the daily purge at 19:00 UTC and the weekly keep-alive "5 19 * * SUN"', () => {
    const w = jsonc('apps/relay/wrangler.jsonc');
    expect(w.triggers).toEqual({ crons: ['* * * * *', '0 19 * * *', '5 19 * * SUN'] });
  });
});
