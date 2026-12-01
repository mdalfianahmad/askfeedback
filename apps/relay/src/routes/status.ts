// GET /api/status: relay, Google and config status (SC-9).
import type { Context } from 'hono';
import { clockFrom } from '../clock.ts';
import type { AppEnv } from '../env.ts';
import type { HostRoute } from './types.ts';

interface GoogleRow {
  state: string;
  last_error: string | null;
  last_success_at: number | null;
}

async function status(c: Context<AppEnv>): Promise<Response> {
  const db = c.env.DB;
  const [google, pending] = await db.batch([
    db.prepare('SELECT state, last_error, last_success_at FROM google_state WHERE id = 1'),
    db.prepare(
      `SELECT (SELECT COUNT(*) FROM submissions WHERE sheet_status = 'pending')
            + (SELECT COUNT(*) FROM sheet_jobs WHERE status = 'pending') AS n`,
    ),
  ]);
  const row = (google!.results[0] as GoogleRow | undefined) ?? null;
  const fakeDriver = c.env.GOOGLE_DRIVER === 'fake';
  return c.json({
    publicBaseUrl: c.env.PUBLIC_BASE_URL,
    google: {
      state: fakeDriver ? 'fake' : (row?.state ?? 'ok'),
      lastError: row?.last_error ?? null,
      lastSuccessAt: row?.last_success_at ?? null,
    },
    pendingWrites: (pending!.results[0] as { n: number }).n,
    serverTime: clockFrom(c.env).now(),
  });
}

export const statusRoutes: HostRoute[] = [{ method: 'GET', path: '/api/status', handler: status }];
