// google_state transitions, the SC-9 `google` block and error-text redaction (US-070).
import type { Env } from '../env.ts';

const TODO = (): never => {
  throw new Error('not implemented');
};

export interface GoogleRow {
  state: string;
  last_error: string | null;
  last_success_at: number | null;
  last_failure_at: number | null;
  last_probe_at: number | null;
}

/** Removes every secret value, cached token and token-shaped string from error text. */
export function redact(_text: string, _env: Env, _extra: readonly string[] = []): string {
  return TODO();
}

export interface GoogleStatus {
  state: 'ok' | 'degraded' | 'needs_reconnect' | 'fake';
  lastError: string | null;
  lastSuccessAt: number | null;
}

/** SC-9 `google`, from the row, the oldest pending submission and the clock. */
export function googleStatus(_env: Env, _row: GoogleRow | null, _oldestPendingAt: number | null, _now: number): GoogleStatus {
  return TODO();
}
