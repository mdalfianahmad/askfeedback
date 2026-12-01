// Daily purge (US-089, cron `0 19 * * *`) and the weekly token keep-alive (US-090, `5 19 * * SUN`).
import { runBatch } from '../batch.ts';
import { clockFrom } from '../clock.ts';
import type { Env } from '../env.ts';
import { probe } from './flush.ts';
import { driverFor } from './select.ts';
import { readGoogle } from './state.ts';

const DAY = 24 * 60 * 60 * 1000;
/** US-089-AC1: written rows of sittings stopped more than this long ago are deleted. */
export const RETENTION_MS = 30 * DAY;
/** US-090-AC1: the token is exercised when the last Google success is older than this. */
export const KEEP_ALIVE_AFTER_MS = 7 * DAY;
/** kv key prefix: what live still needs of a sitting's purged rows (count and last receipt). */
export const PURGED_PREFIX = 'purged:';

const PURGEABLE = `SELECT id FROM sittings WHERE stopped_at IS NOT NULL AND stopped_at < ?1`;

/**
 * US-089: deletes written submissions of sittings stopped more than 30 days ago; pending ones are
 * never deleted (AC2). Home counts come from the sittings table, so they do not move (AC3). Live
 * reads its class count and lastAt from the rows, so the same batch first keeps those figures in
 * kv (`purged:<sittingId>`). One batch: both statements land or neither does.
 */
export async function purgeSubmissions(env: Env, now: number): Promise<void> {
  const db = env.DB;
  const cutoff = now - RETENTION_MS;
  await runBatch(env, [
    db
      .prepare(
        `INSERT INTO kv (key, value, expires_at)
         SELECT '${PURGED_PREFIX}' || sitting_id,
                json_object('lastAny', MAX(received_at),
                            'lastVisible', MAX(CASE WHEN hidden = 0 THEN received_at END),
                            'visible', SUM(hidden = 0)),
                NULL
         FROM submissions
         WHERE sheet_status = 'written' AND sitting_id IN (${PURGEABLE})
         GROUP BY sitting_id
         ON CONFLICT (key) DO UPDATE SET value = json_object(
           'lastAny', MAX(COALESCE(json_extract(kv.value, '$.lastAny'), 0), COALESCE(json_extract(excluded.value, '$.lastAny'), 0)),
           'lastVisible', NULLIF(MAX(COALESCE(json_extract(kv.value, '$.lastVisible'), 0), COALESCE(json_extract(excluded.value, '$.lastVisible'), 0)), 0),
           'visible', COALESCE(json_extract(kv.value, '$.visible'), 0) + COALESCE(json_extract(excluded.value, '$.visible'), 0))`,
      )
      .bind(cutoff),
    db.prepare(`DELETE FROM submissions WHERE sheet_status = 'written' AND sitting_id IN (${PURGEABLE})`).bind(cutoff),
  ]);
}

/** US-090: with the real driver, a refreshToken call when the last Google success is over 7 days old. */
export async function keepTokenAlive(env: Env, now: number): Promise<void> {
  if (env.GOOGLE_DRIVER !== 'real') return;
  const driver = driverFor(env, clockFrom(env));
  if (!driver) return;
  const row = await readGoogle(env.DB);
  const last = row?.last_success_at ?? null;
  if (last !== null && now - last <= KEEP_ALIVE_AFTER_MS) return;
  // AC2: a failure is recorded as US-070 (auth → needs_reconnect).
  await probe(env, driver, now);
}
