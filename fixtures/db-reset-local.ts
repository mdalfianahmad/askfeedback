// `npm run db:reset:local`: regenerate fixtures/seed.sql from fixtures/, drop the local D1 state,
// apply every migration with --local, then load the seed with --local. Never touches a remote database.
import { spawnSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localSeed, toSqlText } from './seed.ts';

const fixtures = dirname(fileURLToPath(import.meta.url));
const relay = join(fixtures, '..', 'apps', 'relay');
const seedFile = join(fixtures, 'seed.sql');
const DATABASE = 'askfeedback';

if (process.argv.some((a) => a.startsWith('--remote'))) {
  console.error('db:reset:local never runs remote.');
  process.exit(1);
}

writeFileSync(seedFile, toSqlText(localSeed()));
console.log('Wrote fixtures/seed.sql');

rmSync(join(relay, '.wrangler', 'state', 'v3', 'd1'), { recursive: true, force: true });
console.log('Dropped local D1 state (apps/relay/.wrangler/state/v3/d1)');

function wrangler(args: string[]): void {
  if (!args.includes('--local')) throw new Error('every wrangler call here must be --local');
  const res = spawnSync('npx', ['wrangler', ...args], {
    cwd: relay,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: 'true' },
  });
  if (res.status !== 0) process.exit(res.status ?? 1);
}

wrangler(['d1', 'migrations', 'apply', DATABASE, '--local']);
wrangler(['d1', 'execute', DATABASE, '--local', '--file', seedFile]);
console.log('Local D1 reset: migrations applied, fixtures loaded.');
