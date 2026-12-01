// The every-minute cron (wrangler.jsonc `triggers.crons`).
import type { Env } from './env.ts';

export async function scheduled(_controller: ScheduledController, _env: Env, _ctx: ExecutionContext): Promise<void> {
  throw new Error('not implemented');
}
