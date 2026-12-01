// US-069 queue and retry so no answer is lost.
import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { KEY_NORMALISED } from '../../../fixtures/index.ts';
import app from '../src/index.ts';
import { backoffMs } from '../src/sheets/flush.ts';
import { BASE, buildEnv, host, json } from './helpers.ts';
import {
  CLASS_HEADER,
  CLASS_NAME,
  MINUTE,
  ask,
  context,
  createItem,
  cron,
  fakeTab,
  flush,
  freshRelay,
  itemRow,
  setFault,
  start,
  subsOf,
} from './sheets-helpers.ts';
import type { Ctx } from './sheets-helpers.ts';

let ctx: Ctx;

beforeEach(async () => {
  await freshRelay();
  ctx = context();
});

/** An item with its spreadsheet and an open sitting whose tab exists. */
async function ready(c: Ctx = ctx, name = CLASS_NAME): Promise<{ id: string; code: string; sid: string; ssId: string }> {
  const item = await createItem(c, 'class', name);
  const sid = await start(c, item.id);
  await flush(c, item.id);
  return { ...item, sid, ssId: (await itemRow(item.id))!.spreadsheet_id! };
}

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

describe('US-069-AC1 background flush', () => {
  it('US-069-AC1: an accepted submission is "pending"; the response does not wait for the flush (waitUntil); on success it is "written" with written_at', async () => {
    const it0 = await ready();
    const gate = deferred();
    let seenDuringWait: unknown[] = [];
    ctx.hooks.sleep = async () => {
      seenDuringWait = await subsOf(it0.id);
      await gate.promise;
    };
    const ec = createExecutionContext();
    const req = new Request(`${BASE}/api/public/items/${it0.code}/submissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Device-Id': '0123456789abcdef0123456789abcdef', 'CF-Connecting-IP': '198.51.100.7' },
      body: JSON.stringify({ submissionId: 'f'.repeat(32), sittingId: it0.sid, text: 'Is silence acceptance?' }),
    });
    const res = await app.fetch(req, buildEnv({ clock: ctx.clock, hooks: ctx.hooks }) as never, ec);
    expect(res.status).toBe(201);
    // The response is out while the flush still waits in the background.
    expect(await subsOf(it0.id)).toEqual([expect.objectContaining({ sheet_status: 'pending', written_at: null })]);
    expect(ctx.rec.count('writeRows')).toBe(0);
    ctx.clock.advance(1_000);
    gate.resolve();
    await waitOnExecutionContext(ec);
    // The background flush saw the row still pending while it waited.
    expect(seenDuringWait).toEqual([expect.objectContaining({ sheet_status: 'pending' })]);
    expect(await subsOf(it0.id)).toEqual([expect.objectContaining({ sheet_status: 'written', written_at: ctx.clock.now() })]);
    expect((await fakeTab(it0.ssId, '1 Dec 2026'))!.rows['2']![3]).toBe('Is silence acceptance?');
  });

  it('US-069-AC1: a failing background flush never fails the submission', async () => {
    const it0 = await ready();
    ctx.rec.fail('writeRows', 'transient');
    const res = await ask(ctx, it0.code, it0.sid, 'Still accepted?');
    expect(res.status).toBe(201);
    expect(await subsOf(it0.id)).toEqual([expect.objectContaining({ sheet_status: 'pending', attempts: 1 })]);
  });
});

describe('US-069-AC2 one flush per item', () => {
  it('US-069-AC2: a second flush that finds the 30 s lease held exits without calling Google', async () => {
    const it0 = await ready();
    await setFault({ kind: 'transient', untilMs: ctx.clock.now() + 1, methods: ['writeRows'] });
    await ask(ctx, it0.code, it0.sid, 'Q1?'); // stays pending (fault), so there is work to do
    ctx.clock.advance(15_000);
    const gate = deferred();
    const holding = deferred();
    ctx.rec.gates.set('writeRows', async () => {
      holding.resolve();
      await gate.promise;
    });
    const first = flush(ctx, it0.id);
    await holding.promise;
    expect((await itemRow(it0.id))!.flush_lease_until).toBe(ctx.clock.now() + 30_000);
    const callsBefore = ctx.rec.calls.length;
    await flush(ctx, it0.id);
    expect(ctx.rec.calls.length).toBe(callsBefore);
    gate.resolve();
    await first;
    expect((await itemRow(it0.id))!.flush_lease_until).toBeNull();
    expect((await subsOf(it0.id))[0]!.sheet_status).toBe('written');
  });

  it('US-069-AC2: a lease left by a flush that died is taken over once its 30 s are up', async () => {
    const it0 = await ready();
    await setFault({ kind: 'transient', untilMs: ctx.clock.now() + 1, methods: ['writeRows'] });
    await ask(ctx, it0.code, it0.sid, 'Q1?');
    ctx.clock.advance(15_000);
    const gate = deferred();
    const holding = deferred();
    ctx.rec.gates.set('writeRows', async () => {
      holding.resolve();
      await gate.promise;
    });
    void flush(ctx, it0.id); // never finishes while the gate is shut: a dead flush
    await holding.promise;
    ctx.rec.gates.clear();
    ctx.clock.advance(29_999);
    await flush(ctx, it0.id);
    expect(ctx.rec.count('writeRows')).toBe(2); // the failed background write and the dead flush
    ctx.clock.advance(1);
    await flush(ctx, it0.id);
    expect(ctx.rec.count('writeRows')).toBe(3);
    expect((await subsOf(it0.id))[0]!.sheet_status).toBe('written');
    gate.resolve();
  });
});

describe('US-069-AC3 batching', () => {
  it('US-069-AC3: 40 submissions arriving within 2 seconds cause at most 3 writeRows calls, each to fixed rows', { timeout: 30_000 }, async () => {
    const it0 = await ready();
    const others = deferred();
    let firstSleeper = true;
    let done = 0;
    ctx.hooks.sleep = async () => {
      if (!firstSleeper) return;
      firstSleeper = false;
      await others.promise; // hold the first flush until every other request has finished
    };
    const all: Promise<Response>[] = [];
    for (let i = 1; i <= 40; i++) {
      all.push(
        ask(ctx, it0.code, it0.sid, `Question ${i}?`).then((r) => {
          done += 1;
          if (done === 39) others.resolve();
          return r;
        }),
      );
      ctx.clock.advance(50);
    }
    await Promise.all(all);
    const writes = ctx.rec.calls.filter((c) => c.method === 'writeRows');
    expect(writes.length).toBeGreaterThanOrEqual(1);
    expect(writes.length).toBeLessThanOrEqual(3);
    const rowNumbers = writes.flatMap((w) => (w.args[2] as { rowNumber: number }[]).map((r) => r.rowNumber));
    expect([...rowNumbers].sort((a, b) => a - b)).toEqual(Array.from({ length: 40 }, (_, i) => i + 2));
    expect((await subsOf(it0.id)).every((s) => s.sheet_status === 'written')).toBe(true);
    const rows = (await fakeTab(it0.ssId, '1 Dec 2026'))!.rows;
    expect(Object.keys(rows)).toHaveLength(41);
  });

  it('US-069-AC3: 120 pending rows go out in batches of at most 50 rows per writeRows (owner: BATCH_ROWS 50)', { timeout: 30_000 }, async () => {
    const it0 = await ready();
    await setFault({ kind: 'transient', untilMs: ctx.clock.now() + 10 * MINUTE, methods: ['writeRows'] });
    for (let i = 1; i <= 120; i++) {
      await ask(ctx, it0.code, it0.sid, `Q${i}`);
      ctx.clock.advance(1_000); // stays under the SC-13 per-item limit
    }
    ctx.clock.advance(60 * MINUTE);
    ctx.rec.calls.length = 0;
    await flush(ctx, it0.id);
    const sizes = ctx.rec.calls.filter((c) => c.method === 'writeRows').map((c) => (c.args[2] as unknown[]).length);
    expect(sizes).toEqual([50, 50, 20]);
    expect((await subsOf(it0.id)).filter((s) => s.sheet_status === 'pending')).toHaveLength(0);
  });
});

describe('US-069-AC4 backoff', () => {
  it('US-069-AC4: backoff is min(15 s × 2^(attempts − 1), 30 min)', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 20].map(backoffMs)).toEqual([15_000, 30_000, 60_000, 120_000, 240_000, 480_000, 960_000, 1_800_000, 1_800_000, 1_800_000]);
  });

  it.each(['rate', 'transient'])('US-069-AC4: on %s, rows stay pending, attempts +1, next_attempt_at = now + backoff; the cron retries due items', async (kind) => {
    const it0 = await ready();
    ctx.rec.fail('writeRows', kind, 9);
    await ask(ctx, it0.code, it0.sid, 'Q?');
    for (let attempts = 1; attempts <= 9; attempts++) {
      const sub = (await subsOf(it0.id))[0]!;
      expect(sub).toMatchObject({ sheet_status: 'pending', attempts, next_attempt_at: ctx.clock.now() + backoffMs(attempts), last_error: `injected ${kind}` });
      // Not due one millisecond early: the cron makes no call.
      ctx.clock.set(sub.next_attempt_at! - 1);
      const before = ctx.rec.count('writeRows');
      await cron(ctx);
      expect(ctx.rec.count('writeRows')).toBe(before);
      ctx.clock.set(sub.next_attempt_at!);
      await cron(ctx);
    }
    expect(await subsOf(it0.id)).toEqual([expect.objectContaining({ sheet_status: 'written', last_error: null, written_at: ctx.clock.now() })]);
  });
});

describe('US-069-AC5 idempotent writes', () => {
  it('US-069-AC5: replaying an already-written batch (answer lost after Google wrote it) leaves the cells identical', async () => {
    const it0 = await ready();
    await setFault({ kind: 'transient', untilMs: ctx.clock.now() + 1, methods: ['writeRows'] });
    for (const q of ['One?', 'Two?', 'Three?']) await ask(ctx, it0.code, it0.sid, q);
    ctx.clock.advance(MINUTE);
    ctx.rec.fail('writeRows', 'transient', 1, true); // Google wrote the rows, the relay never heard
    await flush(ctx, it0.id);
    const afterFirst = (await fakeTab(it0.ssId, '1 Dec 2026'))!.rows;
    expect((await subsOf(it0.id)).map((s) => s.sheet_status)).toEqual(['pending', 'pending', 'pending']);
    ctx.clock.advance(MINUTE);
    await flush(ctx, it0.id);
    const afterReplay = (await fakeTab(it0.ssId, '1 Dec 2026'))!.rows;
    expect(afterReplay).toEqual(afterFirst);
    expect(afterReplay).toEqual({
      '1': CLASS_HEADER,
      '2': ['1 Dec 2026', '7:30:00 pm', CLASS_NAME, 'One?'],
      '3': ['1 Dec 2026', '7:30:00 pm', CLASS_NAME, 'Two?'],
      '4': ['1 Dec 2026', '7:30:00 pm', CLASS_NAME, 'Three?'],
    });
    expect((await subsOf(it0.id)).map((s) => s.sheet_status)).toEqual(['written', 'written', 'written']);
  });
});

describe('US-069-AC6 fault drill', () => {
  it('US-069-AC6: the fake fails every write for 10 minutes while 40 submissions are accepted; after recovery all 40 rows exist exactly once, in row order', { timeout: 30_000 }, async () => {
    const it0 = await ready();
    const t0 = ctx.clock.now();
    await setFault({ kind: 'transient', untilMs: t0 + 10 * MINUTE, methods: ['writeRows'] });
    // 40 submissions over the 10 minutes, one every 15 s, with the every-minute cron running.
    for (let i = 1; i <= 40; i++) {
      ctx.clock.set(t0 + (i - 1) * 15_000);
      const res = await ask(ctx, it0.code, it0.sid, `Drill ${String(i).padStart(2, '0')}`);
      expect(res.status).toBe(201);
      if ((i - 1) % 4 === 0) await cron(ctx);
    }
    expect((await subsOf(it0.id)).filter((s) => s.sheet_status === 'written')).toHaveLength(0);
    // Recovery: the cron keeps running every minute until the queue drains.
    let minutes = 0;
    for (let t = t0 + 10 * MINUTE; t <= t0 + 70 * MINUTE; t += MINUTE) {
      ctx.clock.set(t);
      await cron(ctx);
      minutes += 1;
      if ((await subsOf(it0.id)).every((s) => s.sheet_status === 'written')) break;
    }
    const rows = (await fakeTab(it0.ssId, '1 Dec 2026'))!.rows;
    const data = Object.entries(rows)
      .filter(([n]) => n !== '1')
      .sort(([a], [b]) => Number(a) - Number(b));
    expect(data.map(([n]) => Number(n))).toEqual(Array.from({ length: 40 }, (_, i) => i + 2));
    expect(data.map(([, v]) => v[3])).toEqual(Array.from({ length: 40 }, (_, i) => `Drill ${String(i + 1).padStart(2, '0')}`));
    expect(new Set(data.map(([, v]) => v[3])).size).toBe(40);
    expect((await subsOf(it0.id)).every((s) => s.sheet_status === 'written')).toBe(true);
    console.info(
      `US-069-AC6 drill: ${data.length} rows after ${minutes} recovery minute(s); rows ${data[0]![0]}..${data.at(-1)![0]}: ${data.map(([n, v]) => `${n}=${v[3]!.slice(6)}`).join(' ')}`,
    );
  });
});

describe('US-069-AC7 pendingWrites', () => {
  it('US-069-AC7: pendingWrites = pending submissions + pending jobs, workspace-wide in /api/status and item-only in live', async () => {
    const a = await ready(ctx, CLASS_NAME);
    const b = await ready(ctx, 'Business Law, Thursday');
    await setFault({ kind: 'transient', untilMs: ctx.clock.now() + 10 * MINUTE });
    await ask(ctx, a.code, a.sid, 'A1?');
    await ask(ctx, a.code, a.sid, 'A2?');
    await ask(ctx, b.code, b.sid, 'B1?');
    const api = host(KEY_NORMALISED, { clock: ctx.clock, hooks: ctx.hooks });
    await api.patch(`/api/items/${a.id}`, { name: 'Contracts 102' }); // + 1 rename job for a
    await api.patch(`/api/items/${b.id}`, { name: 'Business Law, Friday' }); // + 1 rename job for b
    const status = async () => (await json<{ pendingWrites: number }>(await api.get('/api/status'))).pendingWrites;
    const live = async (id: string) => (await json<{ pendingWrites: number }>(await api.get(`/api/items/${id}/live`))).pendingWrites;
    expect(await status()).toBe(5);
    expect(await live(a.id)).toBe(3);
    expect(await live(b.id)).toBe(2);
    ctx.clock.advance(60 * MINUTE);
    await flush(ctx, a.id);
    expect(await status()).toBe(2);
    expect(await live(a.id)).toBe(0);
    expect(await live(b.id)).toBe(2);
  });
});

describe('US-069-AC8 cron limit', () => {
  it('US-069-AC8: each cron run handles at most 10 items, oldest due first', async () => {
    const ids: string[] = [];
    for (let i = 1; i <= 12; i++) {
      ids.push((await createItem(ctx, 'class', `Class ${String(i).padStart(2, '0')}`)).id);
      ctx.clock.advance(1_000); // each create job is due 1 s after the previous one
    }
    await cron(ctx);
    const created = () => ctx.rec.calls.filter((c) => c.method === 'createSpreadsheet').map((c) => c.args[0]);
    expect(created()).toEqual(Array.from({ length: 10 }, (_, i) => `Class ${String(i + 1).padStart(2, '0')}`));
    expect((await itemRow(ids[10]!))!.spreadsheet_id).toBeNull();
    expect((await itemRow(ids[11]!))!.spreadsheet_id).toBeNull();
    ctx.clock.advance(MINUTE);
    await cron(ctx);
    expect(created()).toHaveLength(12);
    expect(created().slice(10)).toEqual(['Class 11', 'Class 12']);
  });

  it('US-069-AC8: items that cannot progress (creation backing off, rows waiting for their tab) take no cron slot', { timeout: 30_000 }, async () => {
    const healthy = await ready(ctx, 'Healthy class');
    const t = ctx.clock.now();
    await setFault({ kind: 'transient', untilMs: t + 1, methods: ['writeRows'] });
    await ask(ctx, healthy.code, healthy.sid, 'Healthy row?'); // fails at t: due again at t + 15 s
    ctx.clock.set(t + 5_000);
    await setFault({ kind: 'transient', untilMs: t + 60 * MINUTE, methods: ['createSpreadsheet'] });
    for (let i = 1; i <= 10; i++) {
      const blocked = await createItem(ctx, 'class', `Blocked ${String(i).padStart(2, '0')}`);
      const sid = await start(ctx, blocked.id);
      await flush(ctx, blocked.id); // create fails at t + 5 s: backing off until t + 20 s
      await ask(ctx, blocked.code, sid, 'Waiting for a spreadsheet?'); // a row with no tab yet
    }
    ctx.clock.set(t + 15_000);
    ctx.rec.calls.length = 0;
    await cron(ctx);
    expect((await subsOf(healthy.id))[0]!.sheet_status).toBe('written');
    expect(ctx.rec.calls.map((c) => c.method)).toEqual(['writeRows']);
  });
});
