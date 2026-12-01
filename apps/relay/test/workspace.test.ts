// Area A relay routes: POST /api/workspace (US-001, US-011), verify (US-002), rotate (US-008).
import { env } from 'cloudflare:test';
import { workspaceCreateBody, workspaceRotateBody } from '@askfeedback/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KEY_DISPLAY, KEY_NORMALISED, TEST_NOW } from '../../../fixtures/index.ts';
import { KEY_HASH, workspaceFixture } from '../../../fixtures/seed.ts';
import {
  WRONG_KEY,
  allStoredText,
  expectDenied,
  fixedClock,
  host,
  json,
  rawFetch,
  resetTables,
  seedAsOwner,
  sha256,
  snapshot,
} from './helpers.ts';

const db = env.DB;
const WORKSPACE = 'SELECT id, key_hash, created_at, rotated_at FROM workspace ORDER BY id';
const NEW_KEY = 'H8NBWR2D4TX9K7QM';
const OTHER_NEW_KEY = 'ABCD0123EFGH4567';

const create = (key: unknown, opts: Parameters<typeof rawFetch>[2] = {}) => rawFetch('POST', '/api/workspace', { ...opts, body: { key } });

function captureLogs() {
  const lines: string[] = [];
  for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      lines.push(args.map(String).join(' '));
    });
  }
  return lines;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('US-001 start a new workspace (relay)', () => {
  beforeEach(async () => {
    await resetTables(db, ['workspace', 'rate_counters']);
  });

  it('US-001-AC1: POST /api/workspace {key} on an empty relay returns 201 and stores only sha256(normalised key)', async () => {
    const logs = captureLogs();
    const res = await create(KEY_NORMALISED);
    expect(res.status).toBe(201);
    const text = await res.text();
    expect(text).not.toContain(KEY_NORMALISED);

    const rows = (await snapshot(db, WORKSPACE)) as { key_hash: string; created_at: number }[];
    expect(rows).toHaveLength(1);
    expect(rows[0]!.key_hash).toBe(await sha256(KEY_NORMALISED));
    expect(rows[0]!.key_hash).toBe(KEY_HASH);
    expect(rows[0]!.key_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[0]!.created_at).toBe(TEST_NOW);

    // The key itself is stored nowhere: no table, no log line.
    const stored = await allStoredText(db);
    expect(stored).not.toContain(KEY_NORMALISED);
    expect(stored).not.toContain(KEY_DISPLAY);
    expect(logs.join('\n')).not.toContain(KEY_NORMALISED);
  });

  it('US-001-AC1: an invalid key is refused with 422 VALIDATION and nothing is stored', async () => {
    for (const key of ['K7QM4TX9WR2D8HN', 'K7QM4TX9WR2D8HNBX', 'k7qm4tx9wr2d8hnb', 'K7QM4TX9WR2D8HNU', 12345, null]) {
      const res = await create(key);
      expect(res.status, String(key)).toBe(422);
      expect((await json<{ error: { code: string } }>(res)).error.code).toBe('VALIDATION');
    }
    expect(await snapshot(db, WORKSPACE)).toEqual([]);
  });

  it('US-092-AC6: POST /api/workspace refuses every body the shared workspaceCreateBody schema refuses', async () => {
    // @covers US-092-AC6
    const bodies = [{}, { key: KEY_NORMALISED, extra: 1 }, { newKey: KEY_NORMALISED }, { key: KEY_DISPLAY }];
    for (const body of bodies) {
      expect(workspaceCreateBody.safeParse(body).success, JSON.stringify(body)).toBe(false);
      const res = await rawFetch('POST', '/api/workspace', { body });
      expect(res.status, JSON.stringify(body)).toBe(422);
    }
    const notJson = await rawFetch('POST', '/api/workspace', { rawBody: '{"key":', headers: { 'Content-Type': 'application/json' } });
    expect(notJson.status).toBe(422);
    expect(await snapshot(db, WORKSPACE)).toEqual([]);
  });
});

describe('US-011 a second workspace cannot be created', () => {
  beforeEach(async () => {
    await resetTables(db, ['workspace', 'rate_counters']);
    await seedAsOwner(db, workspaceFixture());
  });

  it('US-011-AC1: a different key returns 409 WORKSPACE_EXISTS and changes nothing', async () => {
    const before = await snapshot(db, WORKSPACE);
    const res = await create(WRONG_KEY);
    expect(res.status).toBe(409);
    expect((await json<{ error: { code: string } }>(res)).error.code).toBe('WORKSPACE_EXISTS');
    expect(await snapshot(db, WORKSPACE)).toEqual(before);
  });

  it('US-011-AC2: repeating the existing key returns 200 (idempotent retry) and changes nothing', async () => {
    const before = await snapshot(db, WORKSPACE);
    const first = await create(KEY_NORMALISED);
    const second = await create(KEY_NORMALISED);
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(await snapshot(db, WORKSPACE)).toEqual(before);
  });

  it('US-011-AC4: each 409 counts as a failed key attempt; the 11th wrong POST within the window is 429 KEY_RATE_LIMITED', async () => {
    const clock = fixedClock();
    const address = '192.0.2.44';
    for (let i = 0; i < 10; i++) {
      const res = await create(WRONG_KEY, { clock, address });
      expect(res.status, `attempt ${i + 1}`).toBe(409);
      clock.advance(1000);
    }
    const eleventh = await create(WRONG_KEY, { clock, address });
    const body = await expectDenied(eleventh);
    expect(eleventh.status).toBe(429);
    expect(body.error.code).toBe('KEY_RATE_LIMITED');

    // The same counter guards host routes: a correct key from this address is now locked out too.
    expect((await host(KEY_NORMALISED, { clock, address }).get('/api/workspace/verify')).status).toBe(429);
    // Another address is unaffected, and nothing changed.
    expect((await create(WRONG_KEY, { clock, address: '192.0.2.45' })).status).toBe(409);
    expect(((await snapshot(db, WORKSPACE)) as { key_hash: string }[])[0]!.key_hash).toBe(KEY_HASH);
  });
});

describe('US-002 join a workspace with a key (relay)', () => {
  beforeEach(async () => {
    await resetTables(db, ['workspace', 'rate_counters']);
    await seedAsOwner(db, workspaceFixture());
  });

  it('US-002-AC1: GET /api/workspace/verify with the valid normalised key returns 200', async () => {
    const res = await host(KEY_NORMALISED).get('/api/workspace/verify');
    expect(res.status).toBe(200);
    expect(await res.text()).not.toContain(KEY_NORMALISED);
  });

  it('US-002-AC1: verify with an unknown key is 401 KEY_INVALID', async () => {
    const body = await expectDenied(await host(WRONG_KEY).get('/api/workspace/verify'));
    expect(body.error.code).toBe('KEY_INVALID');
  });
});

describe('US-008 rotate the key (relay)', () => {
  beforeEach(async () => {
    await resetTables(db, ['workspace', 'rate_counters']);
    await seedAsOwner(db, workspaceFixture());
  });

  it('US-008-AC1: rotate replaces the hash, returns 200, and the old key gets 401 on the next request', async () => {
    const clock = fixedClock();
    clock.advance(60_000);
    const res = await host(KEY_NORMALISED, { clock }).post('/api/workspace/rotate', { newKey: NEW_KEY });
    expect(res.status).toBe(200);
    expect(await res.text()).not.toContain(NEW_KEY);

    const rows = (await snapshot(db, WORKSPACE)) as { key_hash: string; rotated_at: number }[];
    expect(rows).toHaveLength(1);
    expect(rows[0]!.key_hash).toBe(await sha256(NEW_KEY));
    expect(rows[0]!.rotated_at).toBe(TEST_NOW + 60_000);
    expect(await allStoredText(db)).not.toContain(NEW_KEY);

    const old = await expectDenied(await host(KEY_NORMALISED).get('/api/workspace/verify'));
    expect(old.error.code).toBe('KEY_INVALID');
    expect((await host(NEW_KEY).get('/api/workspace/verify')).status).toBe(200);
  });

  it('US-008-AC1: an invalid newKey is 422 and the key is unchanged; a wrong current key is 401', async () => {
    const before = await snapshot(db, WORKSPACE);
    for (const newKey of ['SHORT', 'h8nbwr2d4tx9k7qm', 'H8NB-WR2D-4TX9-K7QM']) {
      expect(workspaceRotateBody.safeParse({ newKey }).success).toBe(false);
      expect((await host(KEY_NORMALISED).post('/api/workspace/rotate', { newKey })).status, newKey).toBe(422);
    }
    expect((await host(KEY_NORMALISED).post('/api/workspace/rotate', { key: NEW_KEY })).status).toBe(422);
    await expectDenied(await host(WRONG_KEY).post('/api/workspace/rotate', { newKey: NEW_KEY }));
    expect(await snapshot(db, WORKSPACE)).toEqual(before);
  });

  it('US-008-AC2: repeating the rotate with the new key and the same newKey returns 200 without change', async () => {
    const clock = fixedClock();
    expect((await host(KEY_NORMALISED, { clock }).post('/api/workspace/rotate', { newKey: NEW_KEY })).status).toBe(200);
    const after = await snapshot(db, WORKSPACE);
    clock.advance(5_000);
    const repeat = await host(NEW_KEY, { clock }).post('/api/workspace/rotate', { newKey: NEW_KEY });
    expect(repeat.status).toBe(200);
    expect(await snapshot(db, WORKSPACE)).toEqual(after);
  });

  it('US-008-AC2: two different rotations racing with the same old key leave exactly one new hash; the loser gets 401', async () => {
    // Both requests pass the key check before either writes, so the conditional UPDATE decides.
    let arrived = 0;
    let release!: () => void;
    const bothChecked = new Promise<void>((r) => {
      release = r;
    });
    const afterKeyCheck = async () => {
      arrived += 1;
      if (arrived === 2) release();
      await bothChecked;
    };
    const [a, b] = await Promise.all([
      host(KEY_NORMALISED, { hooks: { afterKeyCheck } }).post('/api/workspace/rotate', { newKey: NEW_KEY }),
      host(KEY_NORMALISED, { hooks: { afterKeyCheck } }).post('/api/workspace/rotate', { newKey: OTHER_NEW_KEY }),
    ]);
    expect(arrived).toBe(2);
    expect([a.status, b.status].sort()).toEqual([200, 401]);
    const loser = a.status === 401 ? a : b;
    expect((await json<{ error: { code: string } }>(loser)).error.code).toBe('KEY_INVALID');

    const winnerKey = a.status === 200 ? NEW_KEY : OTHER_NEW_KEY;
    const loserKey = winnerKey === NEW_KEY ? OTHER_NEW_KEY : NEW_KEY;
    const rows = (await snapshot(db, WORKSPACE)) as { key_hash: string }[];
    expect(rows).toHaveLength(1);
    expect(rows[0]!.key_hash).toBe(await sha256(winnerKey));
    expect((await host(winnerKey).get('/api/workspace/verify')).status).toBe(200);
    await expectDenied(await host(loserKey).get('/api/workspace/verify'));
  });
});
