// The every-minute cron: auto-stop after 12 hours (US-024), counter cleanup (US-075-AC5), US-026-AC1.
import { createExecutionContext, createScheduledController, env, waitOnExecutionContext } from 'cloudflare:test';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { KEY_NORMALISED, TEST_NOW, homeItems } from '../../../fixtures/index.ts';
import { homeFixture, workspaceFixture } from '../../../fixtures/seed.ts';
import type { SeedFixture } from '../../../fixtures/seed.ts';
import { scheduled } from '../src/cron.ts';
import type { Env } from '../src/env.ts';
import { buildEnv, fixedClock, host, json, phone, resetTables, seedAsOwner, snapshot } from './helpers.ts';

const db = env.DB;
const ITEM_TABLES = ['sheet_jobs', 'submissions', 'sittings', 'form_questions', 'items', 'rate_counters', 'fake_sheets'];
const ECONOMICS = homeItems.find((i) => i.name === 'Introduction to Economics')!;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** Run the cron as the runtime would, at `iso` on the injected clock. */
async function runCron(iso: string): Promise<void> {
  const at = Date.parse(iso);
  const ctx = createExecutionContext();
  await scheduled(createScheduledController({ scheduledTime: at, cron: '* * * * *' }), buildEnv({ clock: fixedClock(at) }) as unknown as Env, ctx);
  await waitOnExecutionContext(ctx);
}

const sittingOf = (id: string) => db.prepare('SELECT * FROM sittings WHERE id = ?').bind(id).first<Record<string, unknown>>();
let n = 0;
const submitAt = (iso: string, sittingId: string) =>
  phone(ECONOMICS.code, { clock: fixedClock(Date.parse(iso)), deviceId: (++n).toString(16).padStart(32, 'e') }).post(
    `/api/public/items/${ECONOMICS.code}/submissions`,
    { submissionId: (++n).toString(16).padStart(32, 'a'), sittingId, text: 'Still there?' },
  );

const counters: SeedFixture = {
  name: 'old-and-new-counters',
  statements: [
    { sql: 'INSERT INTO rate_counters (key, window_start, count) VALUES (?, ?, 3)', params: [`lookup:${'1'.repeat(64)}`, TEST_NOW - DAY - 1] },
    { sql: 'INSERT INTO rate_counters (key, window_start, count) VALUES (?, ?, 3)', params: [`key:${'2'.repeat(64)}`, TEST_NOW - 3 * DAY] },
    { sql: 'INSERT INTO rate_counters (key, window_start, count) VALUES (?, ?, 3)', params: [`lookup:${'1'.repeat(64)}`, TEST_NOW - DAY] },
    { sql: 'INSERT INTO rate_counters (key, window_start, count) VALUES (?, ?, 3)', params: [`subitem:${'3'.repeat(64)}`, TEST_NOW - 30_000] },
  ],
};

beforeAll(async () => {
  await resetTables(db, ['workspace']);
  await seedAsOwner(db, workspaceFixture());
});

beforeEach(async () => {
  await resetTables(db, ITEM_TABLES);
  await seedAsOwner(db, homeFixture());
  await seedAsOwner(db, counters);
});

async function startEconomics(): Promise<string> {
  const res = await host(KEY_NORMALISED).post(`/api/items/${ECONOMICS.id}/session/start`);
  return (await json<{ sitting: { id: string } }>(res)).sitting.id;
}

describe('US-024 sessions stop themselves after 12 hours', () => {
  it('US-024-AC1: the cron run at 2026-12-01T23:30:30Z stops a sitting started at the test clock with stop_reason "auto"', async () => {
    const id = await startEconomics();
    await runCron('2026-12-01T23:30:30Z');
    expect(await sittingOf(id)).toMatchObject({ started_at: TEST_NOW, stopped_at: Date.parse('2026-12-01T23:30:30Z'), stop_reason: 'auto' });
    const status = (await json<{ status: string }>(await host(KEY_NORMALISED).get(`/api/items/${ECONOMICS.id}`))).status;
    expect(status).toBe('not_open');
  });

  it('US-024-AC2: the cron run at 2026-12-01T23:29:00Z leaves it open', async () => {
    const id = await startEconomics();
    const before = await sittingOf(id);
    await runCron('2026-12-01T23:29:00Z');
    expect(await sittingOf(id)).toEqual(before);
    expect(before).toMatchObject({ stopped_at: null, stop_reason: null });
  });

  it('US-024-AC1: boundary: open at 11:59:59.999 after the start, stopped at exactly 12 hours', async () => {
    const id = await startEconomics();
    await runCron(new Date(TEST_NOW + 12 * HOUR - 1).toISOString());
    expect((await sittingOf(id))!.stopped_at).toBeNull();
    await runCron(new Date(TEST_NOW + 12 * HOUR).toISOString());
    expect(await sittingOf(id)).toMatchObject({ stopped_at: TEST_NOW + 12 * HOUR, stop_reason: 'auto' });
  });

  it('US-024-AC3: submissions after auto-stop return 409 SESSION_CLOSED', async () => {
    const id = await startEconomics();
    await runCron('2026-12-01T23:30:30Z');
    const res = await submitAt('2026-12-01T23:31:00Z', id);
    expect(res.status).toBe(409);
    expect((await json<{ error: { code: string } }>(res)).error.code).toBe('SESSION_CLOSED');
  });

  it('the cron leaves sittings already stopped by a host alone and writes nothing to the sheets', async () => {
    await host(KEY_NORMALISED, { clock: fixedClock(TEST_NOW - 20 * HOUR) }).post(`/api/items/${ECONOMICS.id}/session/start`);
    await host(KEY_NORMALISED, { clock: fixedClock(TEST_NOW - 19 * HOUR) }).post(`/api/items/${ECONOMICS.id}/session/stop`);
    const hostStopped = "SELECT * FROM sittings WHERE stop_reason = 'host' ORDER BY id";
    const before = await snapshot(db, hostStopped);
    await runCron('2026-12-01T23:30:30Z');
    expect(await snapshot(db, hostStopped)).toEqual(before);
    // The seeded sittings left open since November are past 12 hours and are stopped too.
    const open = await db.prepare('SELECT COUNT(*) AS n FROM sittings WHERE stopped_at IS NULL').first<{ n: number }>();
    expect(open!.n).toBe(0);
    expect(await snapshot(db, 'SELECT * FROM fake_sheets')).toEqual([]);
  });
});

describe('US-026 the session keeps running while the laptop sleeps', () => {
  it('US-026-AC1: a sitting with no host requests for 11 hours still accepts submissions', async () => {
    const id = await startEconomics();
    // The cron keeps running every minute while no host calls arrive; check it at the 11-hour mark.
    await runCron('2026-12-01T22:30:00Z');
    const res = await submitAt('2026-12-01T22:30:00Z', id);
    expect(res.status).toBe(201);
    expect(await sittingOf(id)).toMatchObject({ stopped_at: null, submission_count: 1 });
  });
});

describe('US-075-AC5 counter cleanup', () => {
  it('US-075-AC5: counters older than 24 hours are deleted by the cron; newer ones stay', async () => {
    await runCron('2026-12-01T11:30:00Z');
    const rows = await snapshot(db, 'SELECT key, window_start FROM rate_counters ORDER BY window_start');
    expect(rows).toEqual([
      { key: `lookup:${'1'.repeat(64)}`, window_start: TEST_NOW - DAY },
      { key: `subitem:${'3'.repeat(64)}`, window_start: TEST_NOW - 30_000 },
    ]);
  });
});
