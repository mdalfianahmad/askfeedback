// TESTING.md section 3: principals and helpers for relay tests.
// Requests go through the real Hono app with an env object built per call, so tests can pin
// the clock (TESTING.md section 4) and build production env combinations (US-088-AC5).
import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test';
import { expect } from 'vitest';
import app from '../src/index.ts';
import type { SeedFixture } from '../../../fixtures/seed.ts';
import { TEST_NOW } from '../../../fixtures/index.ts';

export const BASE = 'https://relay.test';
export const DEFAULT_ADDRESS = '203.0.113.10';
export const WRONG_KEY = 'ZZZZZZZZZZZZZZZZ';

export interface FakeClock {
  now(): number;
  set(ms: number): void;
  advance(ms: number): void;
}

/** A Clock pinned to `start` (default 1 Dec 2026, 7:30 pm SGT). */
export function fixedClock(start = TEST_NOW): FakeClock {
  let t = start;
  return {
    now: () => t,
    set: (ms) => {
      t = ms;
    },
    advance: (ms) => {
      t += ms;
    },
  };
}

export interface TestHooks {
  clock?: { now(): number };
  /** Replaces the SC-1 code generator (US-013-AC5). */
  codeGen?: () => string;
  /** Called before each statement of a multi-statement batch; return true to inject a failing statement there. */
  batchFault?: (index: number) => boolean;
  /** Awaited after the key check passes, before the handler runs (forces rotation races). */
  afterKeyCheck?: () => Promise<void>;
  /** Stub fetch for the real Google driver. */
  fetch?: typeof fetch;
  /** Wraps the selected Sheets driver. */
  sheets?: (driver: unknown) => unknown;
  /** Replaces the flush coalescing wait (default: resolves at once, so tests never wait in real time). */
  sleep?: (ms: number) => Promise<void>;
}

export interface CallOptions {
  /** Overrides merged onto the test env; `undefined` removes a variable. */
  vars?: Record<string, unknown>;
  hooks?: TestHooks;
  clock?: { now(): number };
  /** Client address the relay sees (CF-Connecting-IP). */
  address?: string;
  headers?: Record<string, string>;
}

export function buildEnv(opts: CallOptions = {}): Record<string, unknown> {
  const out: Record<string, unknown> = { ...env };
  for (const [k, v] of Object.entries(opts.vars ?? {})) {
    if (v === undefined) delete out[k];
    else out[k] = v;
  }
  const hooks: TestHooks = { clock: opts.clock ?? fixedClock(), sleep: () => Promise.resolve(), ...opts.hooks };
  out.TEST_HOOKS = hooks;
  return out;
}

/** Any request, any headers. Used for malformed-header denial paths. */
export async function rawFetch(method: string, path: string, init: { body?: unknown; rawBody?: string } & CallOptions = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('CF-Connecting-IP')) headers.set('CF-Connecting-IP', init.address ?? DEFAULT_ADDRESS);
  let body: string | undefined = init.rawBody;
  if (init.body !== undefined) {
    body = JSON.stringify(init.body);
    if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  }
  const ctx = createExecutionContext();
  const res = await app.fetch(new Request(BASE + path, { method, headers, body }), buildEnv(init) as never, ctx);
  await waitOnExecutionContext(ctx);
  return res;
}

export interface Client {
  call(method: string, path: string, body?: unknown): Promise<Response>;
  get(path: string): Promise<Response>;
  post(path: string, body?: unknown): Promise<Response>;
  patch(path: string, body?: unknown): Promise<Response>;
  put(path: string, body?: unknown): Promise<Response>;
  del(path: string): Promise<Response>;
}

function client(headers: Record<string, string>, opts: CallOptions): Client {
  const call = (method: string, path: string, body?: unknown) =>
    rawFetch(method, path, { ...opts, body, headers: { ...headers, ...opts.headers } });
  return {
    call,
    get: (p) => call('GET', p),
    post: (p, b) => call('POST', p, b),
    patch: (p, b) => call('PATCH', p, b),
    put: (p, b) => call('PUT', p, b),
    del: (p) => call('DELETE', p),
  };
}

/** Host principal: sends `Authorization: Bearer <key>`. */
export function host(key: string, opts: CallOptions = {}): Client {
  return client({ Authorization: `Bearer ${key}` }, opts);
}

/** Phone principal: never sends Authorization; sets X-Device-Id and a client address. */
export function phone(_code: string, opts: CallOptions & { deviceId?: string } = {}): Client {
  return client({ 'X-Device-Id': opts.deviceId ?? '0123456789abcdef0123456789abcdef' }, { address: '198.51.100.20', ...opts });
}

/** Direct D1 writes for test setup only (beforeAll/beforeEach), never in a test body. */
export async function seedAsOwner(db: D1Database, fixture: SeedFixture): Promise<void> {
  if (fixture.statements.length === 0) return;
  await db.batch(fixture.statements.map((s) => db.prepare(s.sql).bind(...s.params)));
}

/** Passes only for 401 or 429 with the SC-9 error envelope; throws on 404, 500 and anything else. */
export async function expectDenied(res: Response): Promise<{ error: { code: string; message: string; detail?: unknown } }> {
  if (res.status !== 401 && res.status !== 429) {
    throw new Error(`expected a denial (401/429), got ${res.status}: ${await res.clone().text()}`);
  }
  const body = (await res.json()) as { error?: { code?: unknown; message?: unknown } };
  expect(body.error, 'error envelope').toBeDefined();
  expect(typeof body.error!.code).toBe('string');
  expect(typeof body.error!.message).toBe('string');
  return body as { error: { code: string; message: string } };
}

/** Setup only: empty the named tables (beforeEach), so each test arranges its own state. */
export async function resetTables(db: D1Database, tables: string[]): Promise<void> {
  await db.batch(tables.map((t) => db.prepare(`DELETE FROM ${t}`)));
}

/** sha256 hex, recomputed independently of the relay's helper. */
export async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Every value in every SC-15 table, as text, for "stored nowhere" checks. */
export async function allStoredText(db: D1Database): Promise<string> {
  const tables = ['workspace', 'items', 'form_questions', 'sittings', 'submissions', 'sheet_jobs', 'rate_counters', 'google_state', 'kv', 'fake_sheets'];
  const parts: string[] = [];
  for (const t of tables) parts.push(JSON.stringify((await db.prepare(`SELECT * FROM ${t}`).all()).results));
  return parts.join('\n');
}

/** One fixed query's rows, for before/after non-effect comparisons. */
export async function snapshot(db: D1Database, sql: string): Promise<unknown[]> {
  return (await db.prepare(sql).all()).results;
}

export async function json<T = Record<string, unknown>>(res: Response): Promise<T> {
  return (await res.json()) as T;
}
