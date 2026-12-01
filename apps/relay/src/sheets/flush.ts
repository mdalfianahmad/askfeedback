// The flush engine: per item, jobs in order (create, rename, ensure tab) then rows (US-065..US-072).
import type { Env } from '../env.ts';

const TODO = (): never => {
  throw new Error('not implemented');
};

export interface FlushOptions {
  /** Wait briefly before writing so submissions arriving together share one writeRows (US-069-AC3). */
  coalesce?: boolean;
}

export function flushItem(_env: Env, _itemId: string, _opts: FlushOptions = {}): Promise<void> {
  return TODO();
}

/** The every-minute cron's Google work: the auth probe, then up to 10 due items (US-069-AC8). */
export function runSheetsCron(_env: Env, _now: number): Promise<void> {
  return TODO();
}
