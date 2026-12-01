// GET /api/status: relay, Google and config status (SC-9).
import type { Context } from 'hono';
import { clockFrom } from '../clock.ts';
import type { AppEnv, Env } from '../env.ts';
import type { HostRoute } from './types.ts';

export interface GoogleRow {
  state: string;
  last_error: string | null;
  last_success_at: number | null;
}

/** SC-9 `google`: `fake` whenever GOOGLE_DRIVER=fake, else the google_state row (S4), else `ok`. */
export function googleStatus(env: Env, row: GoogleRow | null) {
  return {
    state: env.GOOGLE_DRIVER === 'fake' ? 'fake' : (row?.state ?? 'ok'),
    lastError: row?.last_error ?? null,
    lastSuccessAt: row?.last_success_at ?? null,
  };
}

export const GOOGLE_ROW_SQL = 'SELECT state, last_error, last_success_at FROM google_state WHERE id = 1';

async function status(c: Context<AppEnv>): Promise<Response> {
  const db = c.env.DB;
  const [google, pending] = await db.batch([
    db.prepare(GOOGLE_ROW_SQL),
    db.prepare(
      `SELECT (SELECT COUNT(*) FROM submissions WHERE sheet_status = 'pending')
            + (SELECT COUNT(*) FROM sheet_jobs WHERE status = 'pending') AS n`,
    ),
  ]);
  const row = (google!.results[0] as GoogleRow | undefined) ?? null;
  return c.json({
    publicBaseUrl: c.env.PUBLIC_BASE_URL,
    google: googleStatus(c.env, row),
    pendingWrites: (pending!.results[0] as { n: number }).n,
    serverTime: clockFrom(c.env).now(),
  });
}

export const statusRoutes: HostRoute[] = [{ method: 'GET', path: '/api/status', handler: status }];
