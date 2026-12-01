// The every-minute cron (wrangler.jsonc `triggers.crons`): Area C auto-stop, SC-13 counter
// cleanup, then the Google work (src/sheets/flush.ts).
import { clockFrom } from './clock.ts';
import type { Env } from './env.ts';
import { runSheetsCron } from './sheets/flush.ts';
import { keepTokenAlive, purgeSubmissions } from './sheets/housekeeping.ts';

/** wrangler.jsonc `triggers.crons`, in Cloudflare's dialect (UTC; SUN = Sunday). */
export const CRON_EVERY_MINUTE = '* * * * *';
/** US-089: 19:00 UTC = 3 am SGT. */
export const CRON_PURGE = '0 19 * * *';
/** US-090: Sunday 19:05 UTC. */
export const CRON_KEEP_ALIVE = '5 19 * * SUN';

/** US-024: a sitting stops itself 12 hours after it started. */
export const AUTO_STOP_AFTER_MS = 12 * 60 * 60 * 1000;
/** SC-13: counters older than 24 hours are deleted. */
export const COUNTER_RETENTION_MS = 24 * 60 * 60 * 1000;

export async function scheduled(controller: ScheduledController, env: Env, _ctx: ExecutionContext): Promise<void> {
  const now = clockFrom(env).now();
  if (controller.cron === CRON_PURGE) return purgeSubmissions(env, now);
  if (controller.cron === CRON_KEEP_ALIVE) return keepTokenAlive(env, now);
  await env.DB.batch([
    env.DB.prepare(`UPDATE sittings SET stopped_at = ?, stop_reason = 'auto' WHERE stopped_at IS NULL AND started_at <= ?`).bind(now, now - AUTO_STOP_AFTER_MS),
    env.DB.prepare('DELETE FROM rate_counters WHERE window_start < ?').bind(now - COUNTER_RETENTION_MS),
  ]);
  await runSheetsCron(env, now);
}
