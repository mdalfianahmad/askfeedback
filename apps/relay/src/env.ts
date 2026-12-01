// SC-11 relay configuration. Values come from wrangler.jsonc vars, .dev.vars and secrets; never from code.
import type { Clock } from './clock.ts';
import type { SheetsDriver } from './sheets/driver.ts';

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  ENVIRONMENT: 'development' | 'production';
  GOOGLE_DRIVER: 'fake' | 'real';
  PUBLIC_BASE_URL: string;
  DRIVE_FOLDER_NAME: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REFRESH_TOKEN?: string;
  RATE_SALT?: string;
  /**
   * Test seams, honoured only when ENVIRONMENT is `development` and only when they are functions
   * (wrangler vars can never hold functions). Tests build env objects with these set.
   */
  TEST_HOOKS?: TestHooks;
}

export interface TestHooks {
  clock?: Clock;
  /** Replaces the SC-1 item code generator. */
  codeGen?: () => string;
  /** Called with each statement index of a multi-statement batch; true injects a failing statement there. */
  batchFault?: (index: number) => boolean;
  /** Awaited after the key check passes, before the handler (lets a test force two requests to race). */
  afterKeyCheck?: () => Promise<void>;
  /** The real Google driver's fetch (a stub that records requests; no test calls Google). */
  fetch?: typeof fetch;
  /** Wraps the selected Sheets driver (call recorders, fault injectors). */
  sheets?: (driver: SheetsDriver) => SheetsDriver;
  /** Replaces the flush coalescing wait. */
  sleep?: (ms: number) => Promise<void>;
}

/** Hono generics for every handler: bindings plus the key hash set by requireKey. */
export interface AppEnv {
  Bindings: Env;
  Variables: { keyHash: string };
}

export const isDevelopment = (env: Env): boolean => env.ENVIRONMENT === 'development';

/** Test seams, or an empty object outside development. */
export function testHooks(env: Env): TestHooks {
  if (!isDevelopment(env) || typeof env.TEST_HOOKS !== 'object' || env.TEST_HOOKS === null) return {};
  const h = env.TEST_HOOKS;
  return {
    clock: h.clock && typeof h.clock.now === 'function' ? h.clock : undefined,
    codeGen: typeof h.codeGen === 'function' ? h.codeGen : undefined,
    batchFault: typeof h.batchFault === 'function' ? h.batchFault : undefined,
    afterKeyCheck: typeof h.afterKeyCheck === 'function' ? h.afterKeyCheck : undefined,
    fetch: typeof h.fetch === 'function' ? h.fetch : undefined,
    sheets: typeof h.sheets === 'function' ? h.sheets : undefined,
    sleep: typeof h.sleep === 'function' ? h.sleep : undefined,
  };
}
