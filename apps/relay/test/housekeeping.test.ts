// US-089 old submissions are purged; US-090 the Google token is kept alive.
import { beforeEach, describe, expect, it } from 'vitest';
import { KEY_NORMALISED, eventQuestions } from '../../../fixtures/index.ts';
import { host, json, snapshot } from './helpers.ts';
import { GoogleStub } from './google-stub.ts';
import {
  CLASS_NAME,
  EVENT_NAME,
  MINUTE,
  ask,
  context,
  createItem,
  cron,
  db,
  flush,
  freshRelay,
  googleRow,
  hostOf,
  putEventForm,
  setFault,
  start,
  stop,
  submit,
  subsOf,
} from './sheets-helpers.ts';
import type { Ctx } from './sheets-helpers.ts';

const DAY = 24 * 60 * MINUTE;
const PURGE = '0 19 * * *';
const KEEP_ALIVE = '5 19 * * SUN';
/** A daily purge run: Wednesday 16 Dec 2026, 19:00 UTC. */
const PURGE_AT = Date.parse('2026-12-16T19:00:00Z');

let ctx: Ctx;

beforeEach(async () => {
  await freshRelay();
  ctx = context(PURGE_AT - 40 * DAY);
});

/** A class whose one sitting got `texts` written to the sheet and stopped at `stoppedAt`. */
async function stoppedClass(name: string, stoppedAt: number, texts: string[], pending: string[] = []) {
  ctx.clock.set(stoppedAt - 60 * MINUTE);
  const item = await createItem(ctx, 'class', name);
  const sid = await start(ctx, item.id);
  await flush(ctx, item.id);
  for (const t of texts) await ask(ctx, item.code, sid, t);
  if (pending.length > 0) {
    await setFault({ kind: 'transient', untilMs: PURGE_AT + 365 * DAY, methods: ['writeRows'] });
    for (const t of pending) await ask(ctx, item.code, sid, t);
    await setFault({ kind: null });
  }
  ctx.clock.set(stoppedAt);
  await stop(ctx, item.id);
  return { ...item, sid };
}

const texts = async (itemId: string) =>
  (await db.prepare('SELECT payload_json, sheet_status FROM submissions WHERE item_id = ? ORDER BY row_number').bind(itemId).all<{ payload_json: string; sheet_status: string }>()).results.map(
    (r) => `${(JSON.parse(r.payload_json) as { text: string }).text}:${r.sheet_status}`,
  );

describe('US-089 purge', () => {
  it('US-089-AC1: the daily cron deletes written submissions whose sitting stopped more than 30 days ago: 30 days 1 minute deleted, 29 days 23 hours kept', async () => {
    const old = await stoppedClass(CLASS_NAME, PURGE_AT - 30 * DAY - MINUTE, ['Old 1?', 'Old 2?']);
    const recent = await stoppedClass('Business Law, Thursday', PURGE_AT - 29 * DAY - 23 * 60 * MINUTE, ['Recent?']);
    const edge = await stoppedClass('Introduction to Economics', PURGE_AT - 30 * DAY, ['Exactly 30 days?']);
    ctx.clock.set(PURGE_AT);
    await cron(ctx, PURGE);
    expect(await texts(old.id)).toEqual([]);
    expect(await texts(recent.id)).toEqual(['Recent?:written']);
    expect(await texts(edge.id)).toEqual(['Exactly 30 days?:written']);
  });

  it('US-089-AC1: only the daily cron purges; the every-minute run at the same instant deletes nothing', async () => {
    const old = await stoppedClass(CLASS_NAME, PURGE_AT - 31 * DAY, ['Old?']);
    ctx.clock.set(PURGE_AT);
    await cron(ctx, '* * * * *');
    expect(await texts(old.id)).toEqual(['Old?:written']);
  });

  it('US-089-AC2: pending submissions are never deleted, whatever their age', async () => {
    const old = await stoppedClass(CLASS_NAME, PURGE_AT - 300 * DAY, ['Written?'], ['Never written 1?', 'Never written 2?']);
    ctx.clock.set(PURGE_AT);
    await setFault({ kind: 'transient', untilMs: PURGE_AT + DAY, methods: ['writeRows'] });
    await cron(ctx, PURGE);
    expect(await texts(old.id)).toEqual(['Never written 1?:pending', 'Never written 2?:pending']);
    // An open sitting's rows are never purged either.
    await setFault({ kind: null });
    ctx.clock.set(PURGE_AT - 60 * DAY);
    const open = await createItem(ctx, 'class', 'Introduction to Economics');
    const sid = await start(ctx, open.id);
    await flush(ctx, open.id);
    await ask(ctx, open.code, sid, 'Open sitting?');
    ctx.clock.set(PURGE_AT);
    await cron(ctx, PURGE);
    expect(await texts(open.id)).toEqual(['Open sitting?:written']);
  });

  it('US-089-AC3: purging changes no count shown on Home (and live keeps its count and lastAt)', async () => {
    const cls = await stoppedClass(CLASS_NAME, PURGE_AT - 31 * DAY, ['One?', 'Two?', 'Three?']);
    // Hide one: the live class count is visible questions only.
    const hideId = (await db.prepare('SELECT submission_id FROM submissions WHERE item_id = ? AND row_number = 3').bind(cls.id).first<{ submission_id: string }>())!.submission_id;
    await hostOf(ctx).post(`/api/items/${cls.id}/questions/${hideId}/hide`);
    ctx.clock.set(PURGE_AT - 32 * DAY - 60 * MINUTE);
    const ev = await createItem(ctx, 'event', EVENT_NAME);
    await putEventForm(ctx, ev.id);
    const esid = await start(ctx, ev.id);
    await flush(ctx, ev.id);
    const q2 = (await db.prepare('SELECT id FROM form_questions WHERE item_id = ? AND position = 1').bind(ev.id).first<{ id: string }>())!.id;
    for (let i = 0; i < 3; i++) {
      ctx.clock.advance(MINUTE);
      expect((await submit(ctx, ev.code, { sittingId: esid, answers: { [q2]: eventQuestions[1]!.options[0]! } })).status).toBe(201);
    }
    ctx.clock.set(PURGE_AT - 32 * DAY);
    await stop(ctx, ev.id);

    ctx.clock.set(PURGE_AT);
    const api = host(KEY_NORMALISED, { clock: ctx.clock });
    const home = async () => json(await api.get('/api/items'));
    const live = async (id: string) => {
      const l = await json<Record<string, unknown>>(await api.get(`/api/items/${id}/live`));
      return { count: l.count, lastAt: l.lastAt, sitting: l.sitting, pendingWrites: l.pendingWrites };
    };
    const before = { home: await home(), cls: await live(cls.id), ev: await live(ev.id) };
    expect(before.cls).toMatchObject({ count: 2, lastAt: expect.any(Number) });
    expect(before.ev).toMatchObject({ count: 3, lastAt: expect.any(Number) });
    await cron(ctx, PURGE);
    expect(await subsOf(cls.id)).toEqual([]);
    expect(await subsOf(ev.id)).toEqual([]);
    expect({ home: await home(), cls: await live(cls.id), ev: await live(ev.id) }).toEqual(before);
  });

  it('US-089-AC1: the purge is one batch: a failure between its two statements leaves submissions and kv untouched', async () => {
    await stoppedClass(CLASS_NAME, PURGE_AT - 31 * DAY, ['One?', 'Two?']);
    const both = async () => [await snapshot(db, 'SELECT * FROM submissions ORDER BY seq'), await snapshot(db, 'SELECT * FROM kv ORDER BY key')];
    const before = await both();
    ctx.clock.set(PURGE_AT);
    ctx.hooks.batchFault = (i: number) => i === 1; // after the kv write, before the delete
    await expect(cron(ctx, PURGE)).rejects.toThrow();
    expect(await both()).toEqual(before);
    ctx.hooks.batchFault = undefined;
    await cron(ctx, PURGE);
    expect((await both())[0]).toEqual([]);
  });
});

// Test values only; none is a real credential.
const REAL = { GOOGLE_DRIVER: 'real', GOOGLE_CLIENT_ID: 'id-x', GOOGLE_CLIENT_SECRET: 'secret-x', GOOGLE_REFRESH_TOKEN: 'refresh-x' };
/** Sunday 20 Dec 2026, 19:05 UTC. */
const SUNDAY = Date.parse('2026-12-20T19:05:00Z');

async function lastSuccess(at: number | null): Promise<void> {
  await db
    .prepare(`INSERT INTO google_state (id, state, last_error, last_success_at) VALUES (1, 'ok', NULL, ?) ON CONFLICT (id) DO UPDATE SET last_success_at = excluded.last_success_at`)
    .bind(at)
    .run();
}

describe('US-090 token keep-alive', () => {
  it.each([
    ['older than 7 days', SUNDAY - 7 * DAY - 1, 1],
    ['never', null, 1],
    ['exactly 7 days', SUNDAY - 7 * DAY, 0],
    ['6 days', SUNDAY - 6 * DAY, 0],
  ])('US-090-AC1: real driver, last success %s (%s): the weekly cron makes %i refreshToken call(s) and records success', async (_label, at, calls) => {
    const stub = new GoogleStub();
    const c = context(SUNDAY, { fetch: stub.fetch });
    await lastSuccess(at);
    await cron(c, KEEP_ALIVE, REAL);
    expect(stub.tokenCalls).toBe(calls);
    expect(stub.apiRequests()).toEqual([]);
    expect(await googleRow()).toMatchObject({ state: 'ok', last_success_at: calls === 1 ? SUNDAY : at });
  });

  it('US-090-AC1: with the fake driver the weekly cron makes no call', async () => {
    const c = context(SUNDAY);
    await lastSuccess(SUNDAY - 30 * DAY);
    await cron(c, KEEP_ALIVE);
    expect(c.rec.calls).toEqual([]);
  });

  it('US-090-AC1: only the weekly cron keeps the token alive; the every-minute run does not', async () => {
    const stub = new GoogleStub();
    const c = context(SUNDAY, { fetch: stub.fetch });
    await lastSuccess(SUNDAY - 30 * DAY);
    await cron(c, '* * * * *', REAL);
    expect(stub.tokenCalls).toBe(0);
  });

  it('US-090-AC2: an invalid_grant failure is handled as US-070: needs_reconnect with last_error', async () => {
    const stub = new GoogleStub();
    stub.fail({ match: (r) => r.url.host === 'oauth2.googleapis.com', status: 400, body: { error: 'invalid_grant', error_description: 'Token has been expired or revoked.' } });
    const c = context(SUNDAY, { fetch: stub.fetch });
    await lastSuccess(SUNDAY - 8 * DAY);
    await cron(c, KEEP_ALIVE, REAL);
    expect(await googleRow()).toMatchObject({
      state: 'needs_reconnect',
      last_error: 'Google 400 invalid_grant: Token has been expired or revoked.',
      last_failure_at: SUNDAY,
      last_success_at: SUNDAY - 8 * DAY,
    });
    const status = await json<{ google: { state: string } }>(await host(KEY_NORMALISED, { clock: c.clock, vars: REAL }).get('/api/status'));
    expect(status.google.state).toBe('needs_reconnect');
  });

  it('US-090-AC2: a transient failure keeps "ok" and records the failure', async () => {
    const stub = new GoogleStub();
    stub.fail({ match: (r) => r.url.host === 'oauth2.googleapis.com', status: 503, body: { error: 'temporarily_unavailable' } });
    const c = context(SUNDAY, { fetch: stub.fetch });
    await lastSuccess(SUNDAY - 8 * DAY);
    await cron(c, KEEP_ALIVE, REAL);
    expect(await googleRow()).toMatchObject({ state: 'ok', last_failure_at: SUNDAY, last_success_at: SUNDAY - 8 * DAY });
  });
});
