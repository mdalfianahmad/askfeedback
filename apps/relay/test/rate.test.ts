// US-075 rate limits on public endpoints (SC-13), with a fixed clock: request n accepted, n+1 refused.
import { env } from 'cloudflare:test';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CLASS_CODE, EVENT_CODE, TEST_NOW, eventQuestions } from '../../../fixtures/index.ts';
import { homeFixture, workspaceFixture } from '../../../fixtures/seed.ts';
import { WRONG_KEY, allStoredText, fixedClock, host, json, phone, rawFetch, resetTables, seedAsOwner, snapshot } from './helpers.ts';
import type { FakeClock } from './helpers.ts';

const db = env.DB;
const ITEM_TABLES = ['sheet_jobs', 'submissions', 'sittings', 'form_questions', 'items', 'rate_counters'];
const SUBMISSIONS = 'SELECT * FROM submissions ORDER BY seq';
const SITTINGS = 'SELECT * FROM sittings ORDER BY id';
const CONTRACTS_SITTING = 'st_mn4k7q00000000000006';
const DINNER_SITTING = 'st_rt8w3h00000000000002';
const ADDRESS = '198.51.100.20';
const HEARD = eventQuestions[1]!.id;
/** High-volume tests (dozens to hundreds of sequential requests) need more than the 5 s default on CI runners. */
const HEAVY_TIMEOUT_MS = 30_000;

type ErrorBody = { error: { code: string; message: string; detail?: { retryAfter?: number } } };

let n = 0;
const sid = () => (++n).toString(16).padStart(32, 'a');
const dev = (i: number) => i.toString(16).padStart(32, 'd');

interface Who {
  deviceId?: string | null;
  address?: string;
  clock?: FakeClock;
}

function submitClass(who: Who, text = 'Why?') {
  const headers: Record<string, string> = who.deviceId === null ? {} : { 'X-Device-Id': who.deviceId ?? dev(1) };
  return rawFetch('POST', `/api/public/items/${CLASS_CODE}/submissions`, {
    body: { submissionId: sid(), sittingId: CONTRACTS_SITTING, text },
    headers,
    address: who.address ?? ADDRESS,
    clock: who.clock,
  });
}

function submitEvent(who: Who) {
  return phone(EVENT_CODE, { deviceId: who.deviceId ?? dev(1), address: who.address ?? ADDRESS, clock: who.clock }).post(
    `/api/public/items/${EVENT_CODE}/submissions`,
    { submissionId: sid(), sittingId: DINNER_SITTING, answers: { [HEARD]: 'Other' } },
  );
}

const lookup = (code: string, clock: FakeClock, address = ADDRESS) => phone(code, { address, clock }).get(`/api/public/items/${code}`);

async function expectLimited(res: Response, retryAfter: number) {
  expect(res.status).toBe(429);
  const body = await json<ErrorBody>(res);
  expect(body.error.code).toBe('RATE_LIMITED');
  expect(body.error.detail).toEqual({ retryAfter });
  expect(res.headers.get('Retry-After')).toBe(String(retryAfter));
}

async function times(count: number, fn: (i: number) => Promise<Response>): Promise<number[]> {
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push((await fn(i)).status);
  return out;
}

beforeAll(async () => {
  await resetTables(db, ['workspace']);
  await seedAsOwner(db, workspaceFixture());
});

beforeEach(async () => {
  await resetTables(db, ITEM_TABLES);
  await seedAsOwner(db, homeFixture());
});

describe('US-075-AC1 every SC-13 row: n accepted, n+1 refused with retryAfter', () => {
  it('US-075-AC1: class submissions per device per item: 5 per 60 s', async () => {
    const clock = fixedClock();
    expect(await times(5, () => submitClass({ clock }))).toEqual(Array(5).fill(201));
    clock.advance(20_000);
    await expectLimited(await submitClass({ clock }), 40);
    // Another device on the same address is unaffected.
    expect((await submitClass({ clock, deviceId: dev(2) })).status).toBe(201);
  });

  it('US-075-AC1: event submissions per device per item: 3 per 60 s', async () => {
    const clock = fixedClock();
    expect(await times(3, () => submitEvent({ clock }))).toEqual(Array(3).fill(201));
    await expectLimited(await submitEvent({ clock }), 60);
  });

  it('US-075-AC1: submissions per address hash per item: 60 per 60 s', { timeout: HEAVY_TIMEOUT_MS }, async () => {
    const clock = fixedClock();
    expect(await times(60, (i) => submitClass({ clock, deviceId: dev(100 + i) }))).toEqual(Array(60).fill(201));
    await expectLimited(await submitClass({ clock, deviceId: dev(999) }), 60);
    expect((await submitClass({ clock, deviceId: dev(999), address: '198.51.100.21' })).status).toBe(201);
  });

  it('US-075-AC1: submissions per item: 300 per 60 s', { timeout: HEAVY_TIMEOUT_MS }, async () => {
    const clock = fixedClock();
    // 300 devices over 6 addresses (50 each), so neither the device nor the address limit is reached.
    const statuses = await times(300, (i) => submitClass({ clock, deviceId: dev(1000 + i), address: `198.51.100.${30 + (i % 6)}` }));
    expect(statuses).toEqual(Array(300).fill(201));
    await expectLimited(await submitClass({ clock, deviceId: dev(5000), address: '198.51.100.99' }), 60);
    // The event item has its own counter.
    expect((await submitEvent({ clock, deviceId: dev(5001), address: '198.51.100.99' })).status).toBe(201);
  });

  it('US-075-AC1: unknown-code lookups per address hash: 30 per 60 s', { timeout: HEAVY_TIMEOUT_MS }, async () => {
    const clock = fixedClock();
    expect(await times(30, (i) => lookup(`ZZZZ${String(i).padStart(2, '0')}`, clock))).toEqual(Array(30).fill(404));
    await expectLimited(await lookup('ZZZZ99', clock), 60);
    // Known codes are never counted or refused; another address has its own counter.
    expect((await lookup(CLASS_CODE, clock)).status).toBe(200);
    expect((await lookup('ZZZZ99', clock, '198.51.100.21')).status).toBe(404);
  });

  it('US-075-AC1: failed key attempts per address hash: 10 per 10 min (429 KEY_RATE_LIMITED)', async () => {
    const clock = fixedClock();
    const wrong = () => host(WRONG_KEY, { clock, address: '192.0.2.77' }).get('/api/workspace/verify');
    expect(await times(10, wrong)).toEqual(Array(10).fill(401));
    const res = await wrong();
    expect(res.status).toBe(429);
    expect((await json<ErrorBody>(res)).error).toMatchObject({ code: 'KEY_RATE_LIMITED', detail: { retryAfter: 600 } });
  });

  it('US-075-AC1: request body: class 8 KB and event 64 KB accepted, one byte more is 413', async () => {
    const pad = (body: object, size: number) => {
      const text = JSON.stringify(body);
      return text + ' '.repeat(size - text.length);
    };
    const post = (code: string, raw: string, i: number) =>
      rawFetch('POST', `/api/public/items/${code}/submissions`, { rawBody: raw, address: ADDRESS, headers: { 'Content-Type': 'application/json', 'X-Device-Id': dev(7000 + i) } });
    const cls = (size: number) => pad({ submissionId: sid(), sittingId: CONTRACTS_SITTING, text: 'Padded?' }, size);
    const evt = (size: number) => pad({ submissionId: sid(), sittingId: DINNER_SITTING, answers: { [HEARD]: 'Other' } }, size);
    expect(new TextEncoder().encode(cls(8192)).length).toBe(8192);
    expect((await post(CLASS_CODE, cls(8192), 1)).status).toBe(201);
    expect((await post(CLASS_CODE, cls(8193), 2)).status).toBe(413);
    expect((await post(EVENT_CODE, evt(65536), 3)).status).toBe(201);
    expect((await post(EVENT_CODE, evt(65537), 4)).status).toBe(413);
  });
});

describe('US-075 windows, non-effect, storage', () => {
  it('US-075-AC2: requests are accepted again once the window has passed', { timeout: HEAVY_TIMEOUT_MS }, async () => {
    const clock = fixedClock();
    expect(await times(5, () => submitClass({ clock }))).toEqual(Array(5).fill(201));
    clock.advance(59_999);
    await expectLimited(await submitClass({ clock }), 1);
    clock.advance(1);
    expect((await submitClass({ clock })).status).toBe(201);
    // The new window started at that request: four more fit, the fifth after it does not.
    expect(await times(4, () => submitClass({ clock }))).toEqual(Array(4).fill(201));
    await expectLimited(await submitClass({ clock }), 60);

    const lookups = fixedClock();
    await times(30, (i) => lookup(`ZZZZ${String(i).padStart(2, '0')}`, lookups));
    expect((await lookup('ZZZZ98', lookups)).status).toBe(429);
    lookups.advance(60_000);
    expect((await lookup('ZZZZ98', lookups)).status).toBe(404);
  });

  it('US-075-AC3: a rate-limited submission creates no row and changes no count', async () => {
    const clock = fixedClock();
    await times(5, () => submitClass({ clock }));
    const before = [await snapshot(db, SUBMISSIONS), await snapshot(db, SITTINGS)];
    const counters = await snapshot(db, 'SELECT key, window_start, count FROM rate_counters ORDER BY key');
    await expectLimited(await submitClass({ clock }, 'Flooding?'), 60);
    expect([await snapshot(db, SUBMISSIONS), await snapshot(db, SITTINGS)]).toEqual(before);
    // The refused request did not consume any counter either.
    expect(await snapshot(db, 'SELECT key, window_start, count FROM rate_counters ORDER BY key')).toEqual(counters);
    const text = await db.prepare(`SELECT COUNT(*) AS n FROM submissions WHERE payload_json LIKE '%Flooding%'`).first<{ n: number }>();
    expect(text!.n).toBe(0);
  });

  it('US-075-AC4: rate_counters keys contain only hashes; the client address and device id appear nowhere in the database', async () => {
    const clock = fixedClock();
    const address = '203.0.113.199';
    const deviceId = dev(4242);
    await submitClass({ clock, address, deviceId });
    await submitClass({ clock, address, deviceId: null });
    await lookup('ZZZZ00', clock, address);
    await host(WRONG_KEY, { clock, address }).get('/api/workspace/verify');
    const keys = (await db.prepare('SELECT key FROM rate_counters').all<{ key: string }>()).results.map((r) => r.key);
    expect(keys.length).toBeGreaterThanOrEqual(5);
    for (const key of keys) expect(key).toMatch(/^[a-z]+:[0-9a-f]{64}$/);
    const everything = await allStoredText(db);
    expect(everything).not.toContain(address);
    expect(everything).not.toContain(deviceId);
  });

  it('US-075-AC6: 40 different device ids from one address, one question each within 60 seconds, are all accepted', { timeout: HEAVY_TIMEOUT_MS }, async () => {
    const clock = fixedClock();
    const statuses = await times(40, (i) => {
      clock.set(TEST_NOW + i * 1000);
      return submitClass({ clock, deviceId: dev(300 + i) }, `Question ${i}?`);
    });
    expect(statuses).toEqual(Array(40).fill(201));
    const count = await db.prepare('SELECT COUNT(*) AS n FROM submissions').first<{ n: number }>();
    expect(count!.n).toBe(40);
  });

  it('a missing or malformed device id falls back to the address hash', async () => {
    const clock = fixedClock();
    const statuses = await times(5, (i) => submitClass({ clock, deviceId: i % 2 === 0 ? null : 'NOT-A-DEVICE' }));
    expect(statuses).toEqual(Array(5).fill(201));
    await expectLimited(await submitClass({ clock, deviceId: null }), 60);
    await expectLimited(await submitClass({ clock, deviceId: 'ABCDEF0123456789ABCDEF0123456789' }), 60);
  });
});
