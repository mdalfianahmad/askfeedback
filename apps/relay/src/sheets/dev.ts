// The fake-Google dev surface (US-073-AC4): GET /__dev/sheets, POST /__dev/sheets/faults.
import type { Hono } from 'hono';
import type { AppEnv } from '../env.ts';

export function registerDevSheetsRoutes(_app: Hono<AppEnv>): void {
  // not implemented
}

/** US-073-AC4: the dev surface exists only with ENVIRONMENT=development and GOOGLE_DRIVER=fake. */
export function devSurfaceEnabled(_env: { ENVIRONMENT: string; GOOGLE_DRIVER: string }): boolean {
  throw new Error('not implemented');
}
