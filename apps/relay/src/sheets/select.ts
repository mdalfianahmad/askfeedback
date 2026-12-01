// Driver selection by GOOGLE_DRIVER (SC-11) and the US-088-AC2 missing-settings check.
import type { Clock } from '../clock.ts';
import type { Env } from '../env.ts';
import { testHooks } from '../env.ts';
import type { SheetsDriver } from './driver.ts';
import { FakeSheetsDriver } from './fake.ts';
import { RealSheetsDriver } from './real.ts';

/** SC-11 Google secrets, in SC-11 order. */
export const GOOGLE_SECRET_NAMES = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REFRESH_TOKEN'] as const;

/** Names of the Google secrets that are missing while GOOGLE_DRIVER=real; never values. */
export function missingGoogleSettings(env: Env): string[] {
  if (env.GOOGLE_DRIVER === 'fake') return [];
  return GOOGLE_SECRET_NAMES.filter((n) => typeof env[n] !== 'string' || env[n] === '');
}

/** The driver for this environment, or null when the real driver lacks its settings. */
export function driverFor(env: Env, clock: Clock): SheetsDriver | null {
  const hooks = testHooks(env);
  let driver: SheetsDriver;
  if (env.GOOGLE_DRIVER === 'fake') {
    driver = new FakeSheetsDriver(env.DB, clock, env.PUBLIC_BASE_URL);
  } else {
    if (missingGoogleSettings(env).length > 0) return null;
    const credentials = { clientId: env.GOOGLE_CLIENT_ID!, clientSecret: env.GOOGLE_CLIENT_SECRET!, refreshToken: env.GOOGLE_REFRESH_TOKEN! };
    driver = new RealSheetsDriver(env.DB, clock, credentials, hooks.fetch ?? ((input, init) => fetch(input, init)));
  }
  return hooks.sheets ? hooks.sheets(driver) : driver;
}
