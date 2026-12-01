// SC-13 fixed windows: a window starts at the first counted request for a key and lasts `periodMs`;
// the first request after it ends starts a new window.

export interface RateResult {
  /** True while the key is within its limit. */
  allowed: boolean;
  count: number;
  /** Whole seconds until the current window ends (0 when there is no live window). */
  retryAfter: number;
}

const retryAfter = (windowStart: number, periodMs: number, now: number) => Math.max(0, Math.ceil((windowStart + periodMs - now) / 1000));

/**
 * Count one request against `key` and report whether it is within `limit`. One statement: it joins
 * the live window when there is one, else opens a new window at `now`.
 */
export async function rateLimit(db: D1Database, key: string, limit: number, periodMs: number, now: number): Promise<RateResult> {
  const row = await db
    .prepare(
      `INSERT INTO rate_counters (key, window_start, count)
       SELECT ?1, COALESCE((SELECT window_start FROM rate_counters
                            WHERE key = ?1 AND window_start > ?2 - ?3
                            ORDER BY window_start DESC LIMIT 1), ?2), 1
       WHERE true
       ON CONFLICT (key, window_start) DO UPDATE SET count = count + 1
       RETURNING window_start, count`,
    )
    .bind(key, now, periodMs)
    .first<{ window_start: number; count: number }>();
  if (!row) throw new Error('rate counter write returned no row');
  return { allowed: row.count <= limit, count: row.count, retryAfter: retryAfter(row.window_start, periodMs, now) };
}

/** Read the live window without counting. `allowed` is false once `limit` requests were counted. */
export async function peekRateLimit(db: D1Database, key: string, limit: number, periodMs: number, now: number): Promise<RateResult> {
  const row = await db
    .prepare(
      `SELECT window_start, count FROM rate_counters
       WHERE key = ?1 AND window_start > ?2 - ?3
       ORDER BY window_start DESC LIMIT 1`,
    )
    .bind(key, now, periodMs)
    .first<{ window_start: number; count: number }>();
  if (!row) return { allowed: true, count: 0, retryAfter: 0 };
  return { allowed: row.count < limit, count: row.count, retryAfter: retryAfter(row.window_start, periodMs, now) };
}

/**
 * Count one request against `key` only while it is within `limit` (a request over the limit
 * changes nothing). Joins the live window or opens one at `now`.
 */
export async function takeRateLimit(db: D1Database, key: string, limit: number, periodMs: number, now: number): Promise<RateResult> {
  const row = await db
    .prepare(
      `INSERT INTO rate_counters (key, window_start, count)
       SELECT ?1, COALESCE((SELECT window_start FROM rate_counters
                            WHERE key = ?1 AND window_start > ?2 - ?3
                            ORDER BY window_start DESC LIMIT 1), ?2), 1
       WHERE true
       ON CONFLICT (key, window_start) DO UPDATE SET count = count + 1 WHERE count < ?4
       RETURNING window_start, count`,
    )
    .bind(key, now, periodMs, limit)
    .first<{ window_start: number; count: number }>();
  if (row) return { allowed: true, count: row.count, retryAfter: retryAfter(row.window_start, periodMs, now) };
  return peekRateLimit(db, key, limit, periodMs, now);
}
