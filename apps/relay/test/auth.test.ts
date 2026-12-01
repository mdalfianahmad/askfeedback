// US-005 host routes need the key; US-006 wrong-key attempts are rate limited.
import { env } from 'cloudflare:test';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../src/index.ts';
import { hostRoutes } from '../src/routes/table.ts';
import { KEY_NORMALISED } from '../../../fixtures/index.ts';
import { workspaceFixture } from '../../../fixtures/seed.ts';
import { WRONG_KEY, expectDenied, fixedClock, host, json, rawFetch, resetTables, seedAsOwner, snapshot } from './helpers.ts';

const db = env.DB;
const COUNTERS = 'SELECT key, window_start, count FROM rate_counters ORDER BY key, window_start';

/** Routes outside key auth: workspace creation, public routes, the dev surface (US-073-AC4), and the
 * harness health check used by the e2e web server (see NOTES.md, S2 deviations). */
function isExempt(method: string, path: string): boolean {
  return (
    (method === 'POST' && path === '/api/workspace') ||
    path.startsWith('/api/public/') ||
    path.startsWith('/__dev/') ||
    (method === 'GET' && path === '/api/health')
  );
}

/** Every concrete route in the router table that needs the key (middleware entries are method ALL). */
function hostRoutesFromRouter(): { method: string; path: string }[] {
  const seen = new Set<string>();
  const out: { method: string; path: string }[] = [];
  for (const r of app.routes) {
    if (r.method === 'ALL' || isExempt(r.method, r.path)) continue;
    const id = `${r.method} ${r.path}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ method: r.method, path: r.path });
  }
  return out;
}

const concrete = (path: string) => path.replace(/:id\b/g, 'it_aaaaaaaaaaaaaaaaaaa1').replace(/:qid\b/g, 'fq_aaaaaaaaaaaaaaaaaaa1');

let addressCounter = 0;
/** A fresh client address per call so denial tests never trip the lockout. */
const freshAddress = () => `198.18.${Math.floor(addressCounter / 250)}.${(addressCounter++ % 250) + 1}`;

const S2_HOST_ROUTES = [
  'GET /api/workspace/verify',
  'POST /api/workspace/rotate',
  'GET /api/status',
  'GET /api/items',
  'POST /api/items',
  'GET /api/items/:id',
  'PATCH /api/items/:id',
  'DELETE /api/items/:id',
];

describe('US-005 relay rejects host calls without a valid key', () => {
  beforeAll(async () => {
    await resetTables(db, ['workspace', 'rate_counters']);
    await seedAsOwner(db, workspaceFixture());
  });

  it('US-005-AC1: every router-table route except the exempt ones returns 401 KEY_INVALID with no Authorization header', async () => {
    const routes = hostRoutesFromRouter();
    expect(routes.map((r) => `${r.method} ${r.path}`)).toEqual(expect.arrayContaining(S2_HOST_ROUTES));
    for (const r of routes) {
      const res = await rawFetch(r.method, concrete(r.path), { body: r.method === 'GET' || r.method === 'DELETE' ? undefined : {}, address: freshAddress() });
      const body = await expectDenied(res);
      expect(res.status, `${r.method} ${r.path}`).toBe(401);
      expect(body.error.code, `${r.method} ${r.path}`).toBe('KEY_INVALID');
    }
  });

  it('US-005-AC1: every keyed route in the router was registered through the host route table', () => {
    const table = new Set(hostRoutes.map((r) => `${r.method} ${r.path}`));
    for (const r of hostRoutesFromRouter()) expect(table.has(`${r.method} ${r.path}`), `${r.method} ${r.path}`).toBe(true);
    expect(table.size).toBe(hostRoutesFromRouter().length);
  });

  it('US-005-AC2: malformed headers and a well-formed unknown key all get the identical 401 body', async () => {
    const variants: Record<string, string | undefined> = {
      none: undefined,
      bareBearer: 'Bearer',
      basic: 'Basic x',
      fifteen: `Bearer ${KEY_NORMALISED.slice(0, 15)}`,
      seventeen: `Bearer ${KEY_NORMALISED}Z`,
      badChar: `Bearer ${KEY_NORMALISED.slice(0, 15)}U`,
      unknown: `Bearer ${WRONG_KEY}`,
    };
    const bodies = new Set<string>();
    for (const r of hostRoutesFromRouter()) {
      for (const [name, auth] of Object.entries(variants)) {
        const res = await rawFetch(r.method, concrete(r.path), {
          headers: auth === undefined ? {} : { Authorization: auth },
          address: freshAddress(),
        });
        expect(res.status, `${name} ${r.method} ${r.path}`).toBe(401);
        bodies.add(await res.text());
      }
    }
    expect(bodies.size).toBe(1);
  });

  it('US-005-AC3: a 401 body contains only the error envelope', async () => {
    const res = await host(WRONG_KEY, { address: freshAddress() }).get('/api/items');
    expect(res.status).toBe(401);
    const body = await json<{ error: Record<string, unknown> }>(res);
    expect(Object.keys(body)).toEqual(['error']);
    expect(Object.keys(body.error).sort()).toEqual(['code', 'message']);
    expect(body.error.code).toBe('KEY_INVALID');
  });

  it('US-005-AC5: preflight from the Tauri origins gets the SC-9 CORS headers; evil.example gets none', async () => {
    for (const origin of ['tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost']) {
      const res = await rawFetch('OPTIONS', '/api/items', {
        headers: { Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization, content-type' },
      });
      expect(res.status, origin).toBeLessThan(300);
      expect(res.headers.get('Access-Control-Allow-Origin')).toBe(origin);
      const allowed = (res.headers.get('Access-Control-Allow-Headers') ?? '').toLowerCase();
      expect(allowed).toContain('authorization');
      expect(allowed).toContain('content-type');
      expect(res.headers.get('Access-Control-Allow-Methods')).toMatch(/PATCH/);
      expect(res.headers.get('Vary')).toMatch(/Origin/);
    }
    const evil = await rawFetch('OPTIONS', '/api/items', { headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'GET' } });
    expect(evil.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('US-005-AC5: the actual response (also a 401) carries the origin for allowed origins only', async () => {
    const ok = await host(KEY_NORMALISED, { headers: { Origin: 'tauri://localhost' } }).get('/api/workspace/verify');
    expect(ok.status).toBe(200);
    expect(ok.headers.get('Access-Control-Allow-Origin')).toBe('tauri://localhost');
    const denied = await host(WRONG_KEY, { headers: { Origin: 'http://tauri.localhost' }, address: freshAddress() }).get('/api/items');
    expect(denied.status).toBe(401);
    expect(denied.headers.get('Access-Control-Allow-Origin')).toBe('http://tauri.localhost');
    const evil = await host(KEY_NORMALISED, { headers: { Origin: 'https://evil.example' } }).get('/api/workspace/verify');
    expect(evil.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('US-005-AC5: dev origins (1420, 4173) are allowed in development only', async () => {
    const production = { ENVIRONMENT: 'production', GOOGLE_DRIVER: 'real', PUBLIC_BASE_URL: 'https://relay.example', RATE_SALT: 's' };
    for (const origin of ['http://localhost:1420', 'http://localhost:4173']) {
      const pre = { Origin: origin, 'Access-Control-Request-Method': 'GET' };
      const dev = await rawFetch('OPTIONS', '/api/items', { headers: pre });
      expect(dev.headers.get('Access-Control-Allow-Origin'), origin).toBe(origin);
      const prod = await rawFetch('OPTIONS', '/api/items', { headers: pre, vars: production });
      expect(prod.headers.get('Access-Control-Allow-Origin'), origin).toBeNull();
    }
    const other = await rawFetch('OPTIONS', '/api/items', { headers: { Origin: 'http://localhost:3000', 'Access-Control-Request-Method': 'GET' } });
    expect(other.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });
});

describe('US-006 wrong-key attempts are rate limited', () => {
  beforeEach(async () => {
    await resetTables(db, ['workspace', 'rate_counters']);
    await seedAsOwner(db, workspaceFixture());
  });

  const address = '192.0.2.10';

  it('US-006-AC1: with a fixed clock the 11th failed attempt within 10 minutes is 429 KEY_RATE_LIMITED with retryAfter in seconds', async () => {
    const clock = fixedClock();
    for (let i = 0; i < 10; i++) {
      const res = await host(WRONG_KEY, { clock, address }).get('/api/items');
      expect(res.status, `attempt ${i + 1}`).toBe(401);
      clock.advance(1000);
    }
    const res = await host(WRONG_KEY, { clock, address }).get('/api/items');
    const body = await expectDenied(res);
    expect(res.status).toBe(429);
    expect(body.error.code).toBe('KEY_RATE_LIMITED');
    // First counted failure at t0; now t0 + 10 s; the window ends at t0 + 600 s.
    expect(body.error.detail).toEqual({ retryAfter: 590 });
    expect(res.headers.get('Retry-After')).toBe('590');
    // A different address is not limited.
    expect((await host(WRONG_KEY, { clock, address: '192.0.2.11' }).get('/api/items')).status).toBe(401);
  });

  it('US-006-AC1: counters are keyed by the salted address hash, never the raw address', async () => {
    await host(WRONG_KEY, { address }).get('/api/items');
    const rows = (await snapshot(db, COUNTERS)) as { key: string }[];
    expect(rows).toHaveLength(1);
    expect(rows[0]!.key).not.toContain(address);
    expect(rows[0]!.key).toMatch(/[0-9a-f]{64}$/);
    await host(WRONG_KEY, { address, vars: { RATE_SALT: 'another-salt' } }).get('/api/items');
    expect(await snapshot(db, COUNTERS)).toHaveLength(2);
  });

  it('US-006-AC2: during the lockout a correct key from that address also returns 429', async () => {
    const clock = fixedClock();
    for (let i = 0; i < 10; i++) await host(WRONG_KEY, { clock, address }).get('/api/items');
    clock.advance(60_000);
    const res = await host(KEY_NORMALISED, { clock, address }).get('/api/items');
    expect(res.status).toBe(429);
    expect((await expectDenied(res)).error.code).toBe('KEY_RATE_LIMITED');
    // POST /api/workspace with the right key is locked out too.
    expect((await rawFetch('POST', '/api/workspace', { clock, address, body: { key: KEY_NORMALISED } })).status).toBe(429);
  });

  it('US-006-AC3: 600 seconds after the first counted failure a correct key returns 200', async () => {
    const clock = fixedClock();
    const t0 = clock.now();
    for (let i = 0; i < 10; i++) {
      await host(WRONG_KEY, { clock, address }).get('/api/items');
      clock.advance(30_000);
    }
    clock.set(t0 + 600_000 - 1);
    expect((await host(KEY_NORMALISED, { clock, address }).get('/api/workspace/verify')).status).toBe(429);
    clock.set(t0 + 600_000);
    expect((await host(KEY_NORMALISED, { clock, address }).get('/api/workspace/verify')).status).toBe(200);
    // A new window starts with the next failure: one wrong key is a plain 401 again.
    expect((await host(WRONG_KEY, { clock, address }).get('/api/items')).status).toBe(401);
  });

  it('US-006-AC4: successful authenticated requests do not increase the counter', async () => {
    const clock = fixedClock();
    for (let i = 0; i < 9; i++) await host(WRONG_KEY, { clock, address }).get('/api/items');
    const before = await snapshot(db, COUNTERS);
    for (let i = 0; i < 20; i++) expect((await host(KEY_NORMALISED, { clock, address }).get('/api/workspace/verify')).status).toBe(200);
    expect(await snapshot(db, COUNTERS)).toEqual(before);
    // The 10th failure is still a 401; only the 11th is refused.
    expect((await host(WRONG_KEY, { clock, address }).get('/api/items')).status).toBe(401);
    expect((await host(WRONG_KEY, { clock, address }).get('/api/items')).status).toBe(429);
  });
});
