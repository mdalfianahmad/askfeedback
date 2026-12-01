// google_state transitions, the SC-9 `google` block and error-text redaction (US-070, US-088-AC2).
// The row holds "ok" or "needs_reconnect"; "degraded" is derived when the status is read.
import type { Env } from '../env.ts';
import type { SheetsError } from './driver.ts';
import { missingGoogleSettings } from './select.ts';

export interface GoogleRow {
  state: string;
  last_error: string | null;
  last_success_at: number | null;
  last_failure_at: number | null;
  last_probe_at: number | null;
}

export const GOOGLE_ROW_SQL = 'SELECT state, last_error, last_success_at, last_failure_at, last_probe_at FROM google_state WHERE id = 1';
/** US-070-AC4: rows pending longer than this after a failure make the state "degraded". */
export const DEGRADED_AFTER_MS = 60_000;
/** US-070-AC1: one refreshToken probe per this interval while "needs_reconnect". */
export const PROBE_EVERY_MS = 10 * 60_000;
const MAX_ERROR = 300;

const TOKEN_SHAPES = [
  /ya29\.[0-9A-Za-z._~+/=-]+/g, // Google access tokens
  /1\/\/[0-9A-Za-z._~+/=-]+/g, // Google refresh tokens
  /Bearer\s+[0-9A-Za-z._~+/=-]+/gi,
];

/** Removes every secret value, every extra value given and every token-shaped string. */
export function redact(text: string, env: Env, extra: readonly (string | null | undefined)[] = []): string {
  let out = text;
  const values = [env.GOOGLE_CLIENT_SECRET, env.GOOGLE_REFRESH_TOKEN, env.GOOGLE_CLIENT_ID, env.RATE_SALT, ...extra];
  for (const v of values) if (typeof v === 'string' && v.length >= 4) out = out.split(v).join('[redacted]');
  for (const re of TOKEN_SHAPES) out = out.replace(re, '[redacted]');
  return out.slice(0, MAX_ERROR);
}

export const readGoogle = (db: D1Database) => db.prepare(GOOGLE_ROW_SQL).first<GoogleRow>();

const UPSERT = `INSERT INTO google_state (id, state, last_error, last_success_at, last_failure_at, last_probe_at)
                VALUES (1, ?1, ?2, ?3, ?4, ?5)
                ON CONFLICT (id) DO UPDATE SET `;

/** A Google call succeeded: "ok", last_success_at = now, no error. */
export function recordSuccess(db: D1Database, now: number): D1PreparedStatement {
  return db.prepare(`${UPSERT} state = 'ok', last_error = NULL, last_success_at = excluded.last_success_at`).bind('ok', null, now, null, null);
}

/** A Google call failed: an auth error means "needs_reconnect"; anything else keeps the state. */
export function recordFailure(db: D1Database, env: Env, err: SheetsError, now: number): D1PreparedStatement {
  const message = redact(err.message, env);
  if (err.kind === 'auth') {
    return db
      .prepare(`${UPSERT} state = 'needs_reconnect', last_error = excluded.last_error, last_failure_at = excluded.last_failure_at`)
      .bind('needs_reconnect', message, null, now, null);
  }
  return db.prepare(`${UPSERT} last_error = excluded.last_error, last_failure_at = excluded.last_failure_at`).bind('ok', message, null, now, null);
}

/** Marks a probe as made at `now`. */
export function recordProbe(db: D1Database, now: number): D1PreparedStatement {
  return db.prepare(`${UPSERT} last_probe_at = excluded.last_probe_at`).bind('needs_reconnect', null, null, now, now);
}

/** True when the last probe (or, before any probe, the failure) is PROBE_EVERY_MS old. */
export function probeDue(row: GoogleRow, now: number): boolean {
  const since = row.last_probe_at ?? row.last_failure_at ?? 0;
  return now - since >= PROBE_EVERY_MS;
}

export interface GoogleStatus {
  state: 'ok' | 'degraded' | 'needs_reconnect' | 'fake';
  lastError: string | null;
  lastSuccessAt: number | null;
}

/** SC-9 `google`, from the row, the oldest pending submission and the clock (US-070-AC4, US-088-AC2). */
export function googleStatus(env: Env, row: GoogleRow | null, oldestPendingAt: number | null, now: number): GoogleStatus {
  const lastSuccessAt = row?.last_success_at ?? null;
  const lastError = row?.last_error ? redact(row.last_error, env) : null;
  if (env.GOOGLE_DRIVER === 'fake') return { state: 'fake', lastError, lastSuccessAt };
  const missing = missingGoogleSettings(env);
  if (missing.length > 0) return { state: 'needs_reconnect', lastError: `Google settings missing: ${missing.join(', ')}`, lastSuccessAt };
  if (row?.state === 'needs_reconnect') return { state: 'needs_reconnect', lastError, lastSuccessAt };
  const failedSinceSuccess = row !== null && row.last_failure_at !== null && (row.last_success_at === null || row.last_failure_at >= row.last_success_at);
  const stale = oldestPendingAt !== null && now - oldestPendingAt > DEGRADED_AFTER_MS;
  return { state: failedSinceSuccess && stale ? 'degraded' : 'ok', lastError, lastSuccessAt };
}

/** The oldest pending submission's receipt time, workspace-wide (the input to "degraded"). */
export const OLDEST_PENDING_SQL = `SELECT MIN(received_at) AS t FROM submissions WHERE sheet_status = 'pending'`;
