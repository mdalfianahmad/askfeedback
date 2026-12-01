// `npm run dev:relay`: copy .dev.vars.example to .dev.vars when missing, then start `wrangler dev` (local only).
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const devVars = join(root, '.dev.vars');
if (!existsSync(devVars)) {
  copyFileSync(join(root, '.dev.vars.example'), devVars);
  console.log('Created apps/relay/.dev.vars from .dev.vars.example');
}

const args = ['wrangler', 'dev', '--local', '--port', '8787', ...process.argv.slice(2)];
if (args.some((a) => a.startsWith('--remote'))) {
  console.error('dev:relay never runs remote.');
  process.exit(1);
}
const child = spawn('npx', args, {
  cwd: root,
  stdio: 'inherit',
  env: { WRANGLER_SEND_METRICS: 'false', ...process.env },
});
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
child.on('exit', (code) => process.exit(code ?? 0));
