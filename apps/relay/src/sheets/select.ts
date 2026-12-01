// Driver selection by GOOGLE_DRIVER (SC-11) and the US-088-AC2 missing-settings check.
import type { Clock } from '../clock.ts';
import type { Env } from '../env.ts';
import type { SheetsDriver } from './driver.ts';

const TODO = (): never => {
  throw new Error('not implemented');
};

/** Names of the Google secrets that are missing while GOOGLE_DRIVER=real; never values. */
export function missingGoogleSettings(_env: Env): string[] {
  return TODO();
}

/** The driver for this environment, or null when the real driver lacks its settings. */
export function driverFor(_env: Env, _clock: Clock): SheetsDriver | null {
  return TODO();
}
