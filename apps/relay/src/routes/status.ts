// GET /api/status: relay, Google and config status (SC-9).
import type { Context } from 'hono';
import { clockFrom } from '../clock.ts';
import type { AppEnv } from '../env.ts';
import { GOOGLE_ROW_SQL, OLDEST_PENDING_SQL, googleStatus } from '../sheets/state.ts';
import type { GoogleRow } from '../sheets/state.ts';
import type { HostRoute } from './types.ts';

async function status(c: Context<AppEnv>): Promise<Response> {
  const db = c.env.DB;
  const now = clockFrom(c.env).now();
  const [google, pending, oldest] = await db.batch([
    db.prepare(GOOGLE_ROW_SQL),
    db.prepare(
      `SELECT (SELECT COUNT(*) FROM submissions WHERE sheet_status = 'pending')
            + (SELECT COUNT(*) FROM sheet_jobs WHERE status = 'pending') AS n`,
    ),
    db.prepare(OLDEST_PENDING_SQL),
  ]);
  const row = (google!.results[0] as GoogleRow | undefined) ?? null;
  return c.json({
    publicBaseUrl: c.env.PUBLIC_BASE_URL,
    // US-070-AC4, US-088-AC2.
    google: googleStatus(c.env, row, (oldest!.results[0] as { t: number | null }).t, now),
    // US-069-AC7: workspace-wide.
    pendingWrites: (pending!.results[0] as { n: number }).n,
    serverTime: now,
  });
}

export const statusRoutes: HostRoute[] = [{ method: 'GET', path: '/api/status', handler: status }];
