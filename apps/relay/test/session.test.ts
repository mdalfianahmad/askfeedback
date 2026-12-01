// Area C: start and stop a sitting (US-020, US-021, US-022, US-023, US-025), Start rules from other
// areas (US-016-AC4, US-044-AC2, US-047-AC1) and rotation (US-009-AC3).
import { env } from 'cloudflare:test';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { KEY_NORMALISED, TEST_NOW, eventQuestions, homeItems } from '../../../fixtures/index.ts';
import { homeFixture, workspaceFixture } from '../../../fixtures/seed.ts';
import type { SeedFixture } from '../../../fixtures/seed.ts';
import { ensureTabHeader } from '../src/jobs.ts';
import { fixedClock, host, json, phone, resetTables, seedAsOwner, snapshot } from './helpers.ts';
import type { CallOptions } from './helpers.ts';

const db = env.DB;
const ITEM_TABLES = ['sheet_jobs', 'submissions', 'sittings', 'form_questions', 'items'];
const SITTINGS = 'SELECT * FROM sittings ORDER BY id';
const JOBS = 'SELECT * FROM sheet_jobs ORDER BY id';
const SUBMISSIONS = 'SELECT * FROM submissions ORDER BY seq';
const HOUR = 60 * 60 * 1000;

interface Sitting {
  id: string;
  startedAt: number;
  stoppedAt: number | null;
  stopReason: 'host' | 'auto' | null;
  tabTitle: string;
}
type ErrorBody = { error: { code: string; message: string; detail?: { questionIndex: number; rule: string } } };

const api = (opts: CallOptions = {}) => host(KEY_NORMALISED, opts);
const byName = (name: string) => homeItems.find((i) => i.name === name)!;
const CONTRACTS = byName('Contracts 101, Tuesday evening'); // open class
const BUSINESS = byName('Business Law, Thursday'); // stopped class
const ECONOMICS = byName('Introduction to Economics'); // never run class
const DINNER = byName('Annual Community Dinner'); // open event
const OPEN_HOUSE = byName('Open House 2026'); // stopped event, 5 questions
const VOLUNTEER = byName('Volunteer Training Day'); // event, no questions
const CONTRACTS_OPEN_SITTING = 'st_mn4k7q00000000000006';
const DINNER_OPEN_SITTING = 'st_rt8w3h00000000000002';

const start = (id: string, opts?: CallOptions) => api(opts).post(`/api/items/${id}/session/start`);
const stop = (id: string, opts?: CallOptions) => api(opts).post(`/api/items/${id}/session/stop`);
const at = (iso: string) => ({ clock: fixedClock(Date.parse(iso)) });

/** Events whose forms break one SC-6 Start rule each, an archived class, and a class with an auto-stopped sitting today. */
const BROKEN = {
  emptyText: 'it_brokenform000000001',
  noOptions: 'it_brokenform000000002',
  emptyOption: 'it_brokenform000000003',
  duplicate: 'it_brokenform000000004',
};
const ARCHIVED = 'it_archivedclass000001';
const AUTO_TODAY = 'it_autostoppedtoday001';

function brokenEvent(id: string, code: string, questions: { text: string; type: string; options: string[] }[]) {
  return [
    {
      sql: `INSERT INTO items (id, kind, name, code, form_title, form_description, form_version, spreadsheet_state, created_at, updated_at)
            VALUES (?, 'event', ?, ?, ?, '', 3, 'ready', ?, ?)`,
      params: [id, `Broken ${code}`, code, `Broken ${code}`, TEST_NOW - 10 * HOUR, TEST_NOW - 10 * HOUR],
    },
    ...questions.map((q, i) => ({
      sql: `INSERT INTO form_questions (id, item_id, position, text, type, required, options_json) VALUES (?, ?, ?, ?, ?, 0, ?)`,
      params: [`fq_${code.toLowerCase()}0000000000000${i}`, id, i, q.text, q.type, JSON.stringify(q.options)],
    })),
  ];
}

const extras: SeedFixture = {
  name: 'session-extras',
  statements: [
    ...brokenEvent(BROKEN.emptyText, 'BRK001', [
      { text: 'Fine?', type: 'short', options: [] },
      { text: '', type: 'short', options: [] },
    ]),
    ...brokenEvent(BROKEN.noOptions, 'BRK002', [{ text: 'Pick', type: 'multiple_choice', options: [] }]),
    ...brokenEvent(BROKEN.emptyOption, 'BRK003', [
      { text: 'Fine?', type: 'short', options: [] },
      { text: 'Pick', type: 'checkboxes', options: ['A', ''] },
    ]),
    ...brokenEvent(BROKEN.duplicate, 'BRK004', [{ text: 'Pick', type: 'multiple_choice', options: ['Dinner', 'dinner'] }]),
    {
      sql: `INSERT INTO items (id, kind, name, code, form_version, spreadsheet_state, archived_at, created_at, updated_at)
            VALUES (?, 'class', 'Archived Seminar', 'AR7CHV', 1, 'ready', ?, ?, ?)`,
      params: [ARCHIVED, TEST_NOW - HOUR, TEST_NOW - 5 * HOUR, TEST_NOW - HOUR],
    },
    {
      sql: `INSERT INTO items (id, kind, name, code, form_version, spreadsheet_state, created_at, updated_at)
            VALUES (?, 'class', 'Morning Tutorial', 'AUT0ST', 1, 'ready', ?, ?)`,
      params: [AUTO_TODAY, TEST_NOW - 20 * HOUR, TEST_NOW - 20 * HOUR],
    },
    {
      // 1 Dec 2026 12:30 am SGT, stopped by the cron 12 hours later.
      sql: `INSERT INTO sittings (id, item_id, started_at, stopped_at, stop_reason, tab_title, name_snapshot, next_row, submission_count)
            VALUES ('st_autostoppedtoday01', ?, ?, ?, 'auto', '1 Dec 2026', 'Morning Tutorial', 2, 0)`,
      params: [AUTO_TODAY, Date.parse('2026-11-30T16:30:00Z'), Date.parse('2026-12-01T04:30:30Z')],
    },
    // Queued work for the open class: one unwritten submission and one pending job (US-022-AC4).
    {
      sql: `INSERT INTO submissions (submission_id, sitting_id, item_id, received_at, row_number, payload_json, sheet_status)
            VALUES ('0123456789abcdef0123456789abcde0', ?, ?, ?, 15, '{"text":"Queued?"}', 'pending')`,
      params: [CONTRACTS_OPEN_SITTING, CONTRACTS.id, TEST_NOW - 60_000],
    },
    {
      sql: `INSERT INTO sheet_jobs (id, item_id, sitting_id, kind, status, attempts, next_attempt_at, created_at)
            VALUES ('jb_queuedforcontract01', ?, ?, 'ensure_tab', 'pending', 2, ?, ?)`,
      params: [CONTRACTS.id, CONTRACTS_OPEN_SITTING, TEST_NOW + 60_000, TEST_NOW - HOUR],
    },
  ],
};

beforeAll(async () => {
  await resetTables(db, ['workspace', 'rate_counters']);
  await seedAsOwner(db, workspaceFixture());
});

beforeEach(async () => {
  await resetTables(db, ITEM_TABLES);
  await seedAsOwner(db, homeFixture());
  await seedAsOwner(db, extras);
});

async function sittingRow(id: string) {
  return db.prepare('SELECT * FROM sittings WHERE id = ?').bind(id).first<Record<string, unknown>>();
}
async function itemStatus(id: string) {
  return (await json<{ status: string }>(await api().get(`/api/items/${id}`))).status;
}
async function jobsFor(sittingId: string) {
  return (await db.prepare('SELECT * FROM sheet_jobs WHERE sitting_id = ?').bind(sittingId).all<Record<string, unknown>>()).results;
}

describe('US-020 start a class session', () => {
  it('US-020-AC1: start on a stopped class creates a sitting (tab "1 Dec 2026", name snapshot, next_row 2), returns 200 with it, status becomes open', async () => {
    expect(await itemStatus(BUSINESS.id)).toBe('not_open');
    const res = await start(BUSINESS.id);
    expect(res.status).toBe(200);
    const { sitting } = await json<{ sitting: Sitting }>(res);
    expect(sitting).toEqual({ id: expect.stringMatching(/^st_[0-9a-z]{20}$/), startedAt: TEST_NOW, stoppedAt: null, stopReason: null, tabTitle: '1 Dec 2026' });
    const row = await sittingRow(sitting.id);
    expect(row).toMatchObject({
      item_id: BUSINESS.id,
      started_at: TEST_NOW,
      stopped_at: null,
      stop_reason: null,
      tab_title: '1 Dec 2026',
      name_snapshot: 'Business Law, Thursday',
      next_row: 2,
      submission_count: 0,
      questions_snapshot_json: null,
    });
    expect(await itemStatus(BUSINESS.id)).toBe('open');
  });

  it('US-020-AC2: start inserts exactly one ensure_tab job carrying the SC-8 class header', async () => {
    const before = await snapshot(db, JOBS);
    const { sitting } = await json<{ sitting: Sitting }>(await start(ECONOMICS.id));
    const after = (await snapshot(db, JOBS)) as Record<string, unknown>[];
    expect(after.length).toBe(before.length + 1);
    const jobs = await jobsFor(sitting.id);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ item_id: ECONOMICS.id, kind: 'ensure_tab', status: 'pending', attempts: 0 });
    expect(await ensureTabHeader(db, jobs[0]!.id as string)).toEqual(['Date', 'Time', 'Class name', 'Question']);
  });

  it('US-020-AC3: start on an already open class returns 200 with the existing sitting and creates nothing', async () => {
    const before = [await snapshot(db, SITTINGS), await snapshot(db, JOBS)];
    const res = await start(CONTRACTS.id);
    expect(res.status).toBe(200);
    const { sitting } = await json<{ sitting: Sitting }>(res);
    expect(sitting.id).toBe(CONTRACTS_OPEN_SITTING);
    expect(sitting.stoppedAt).toBeNull();
    expect([await snapshot(db, SITTINGS), await snapshot(db, JOBS)]).toEqual(before);
  });

  it('US-020-AC6: with a fault injected after the first statement of the start batch, neither the sitting nor its job exists', async () => {
    const before = [await snapshot(db, SITTINGS), await snapshot(db, JOBS)];
    const res = await start(ECONOMICS.id, { hooks: { batchFault: (i) => i === 1 } });
    expect(res.status).toBe(500);
    expect([await snapshot(db, SITTINGS), await snapshot(db, JOBS)]).toEqual(before);
    expect(await itemStatus(ECONOMICS.id)).toBe('not_open');
    // Without the fault the same start succeeds.
    expect((await start(ECONOMICS.id)).status).toBe(200);
  });
});

describe('US-021 start an event session', () => {
  it('US-021-AC1: start stores the question snapshot (id, text, type, required, options, in order) and form version, and queues ensure_tab with the event header', async () => {
    // Save the same questions once through the API so the form version moves to 2.
    const form = (await json<{ form: { questions: unknown[] } }>(await api().get(`/api/items/${OPEN_HOUSE.id}`))).form;
    expect((await api().put(`/api/items/${OPEN_HOUSE.id}/form`, { title: 'Open House 2026', description: '', version: 1, questions: form.questions })).status).toBe(200);
    const res = await start(OPEN_HOUSE.id);
    expect(res.status).toBe(200);
    const { sitting } = await json<{ sitting: Sitting }>(res);
    const row = await sittingRow(sitting.id);
    const expected = eventQuestions.map((q, i) => ({ id: `fq_qw5e8n0000000000000${i + 1}`.slice(0, 23), text: q.text, type: q.type, required: q.required, options: q.options }));
    const stored = await db
      .prepare('SELECT id, text, type, required, options_json FROM form_questions WHERE item_id = ? ORDER BY position')
      .bind(OPEN_HOUSE.id)
      .all<{ id: string; text: string; type: string; required: number; options_json: string }>();
    expect(stored.results.map((q) => q.id)).toEqual(expected.map((q) => q.id));
    expect(JSON.parse(row!.questions_snapshot_json as string)).toEqual(expected);
    expect(row!.form_version).toBe(2);
    expect(row!.name_snapshot).toBe('Open House 2026');
    const jobs = await jobsFor(sitting.id);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]!.kind).toBe('ensure_tab');
    expect(await ensureTabHeader(db, jobs[0]!.id as string)).toEqual(['Date', 'Time', 'Event name', ...eventQuestions.map((q) => q.text)]);
  });

  it('US-021-AC2: start with zero questions returns 422 FORM_EMPTY and writes nothing', async () => {
    const before = [await snapshot(db, SITTINGS), await snapshot(db, JOBS)];
    const res = await start(VOLUNTEER.id);
    expect(res.status).toBe(422);
    expect(await json<ErrorBody>(res)).toEqual({ error: { code: 'FORM_EMPTY', message: 'Add at least one question before starting.' } });
    expect([await snapshot(db, SITTINGS), await snapshot(db, JOBS)]).toEqual(before);
  });

  it('US-021-AC3: empty question text, no options, an empty option or duplicate options return 422 FORM_INVALID with questionIndex and rule', async () => {
    const before = [await snapshot(db, SITTINGS), await snapshot(db, JOBS)];
    const cases: [string, number, string][] = [
      [BROKEN.emptyText, 1, 'text_empty'],
      [BROKEN.noOptions, 0, 'options_missing'],
      [BROKEN.emptyOption, 1, 'option_empty'],
      [BROKEN.duplicate, 0, 'options_duplicate'],
    ];
    for (const [id, questionIndex, rule] of cases) {
      const res = await start(id);
      expect(res.status, rule).toBe(422);
      const body = await json<ErrorBody>(res);
      expect(body.error.code).toBe('FORM_INVALID');
      expect(typeof body.error.message).toBe('string');
      expect(body.error.detail).toEqual({ questionIndex, rule });
    }
    expect([await snapshot(db, SITTINGS), await snapshot(db, JOBS)]).toEqual(before);
  });

  it('US-021-AC6: start on an already open event returns the existing sitting', async () => {
    const before = [await snapshot(db, SITTINGS), await snapshot(db, JOBS)];
    const res = await start(DINNER.id);
    expect(res.status).toBe(200);
    expect((await json<{ sitting: Sitting }>(res)).sitting.id).toBe(DINNER_OPEN_SITTING);
    expect([await snapshot(db, SITTINGS), await snapshot(db, JOBS)]).toEqual(before);
  });
});

describe('US-016-AC4 archived items cannot start', () => {
  it('US-016-AC4: start on an archived item returns 409 ITEM_ARCHIVED and writes nothing', async () => {
    const before = [await snapshot(db, SITTINGS), await snapshot(db, JOBS)];
    const res = await start(ARCHIVED);
    expect(res.status).toBe(409);
    expect((await json<ErrorBody>(res)).error.code).toBe('ITEM_ARCHIVED');
    expect([await snapshot(db, SITTINGS), await snapshot(db, JOBS)]).toEqual(before);
  });

  it('start on an unknown or deleted item returns 404', async () => {
    expect((await start('it_doesnotexist0000000')).status).toBe(404);
    expect((await api().del(`/api/items/${ECONOMICS.id}`)).status).toBe(204);
    expect((await start(ECONOMICS.id)).status).toBe(404);
    expect((await stop(ECONOMICS.id)).status).toBe(404);
  });
});

describe('US-044-AC2 and US-047-AC1 questions at Start', () => {
  it('US-044-AC2: required is copied into the sitting snapshot at Start', async () => {
    const form = (await json<{ form: { questions: { required: boolean }[] } }>(await api().get(`/api/items/${OPEN_HOUSE.id}`))).form;
    const flipped = form.questions.map((q) => ({ ...q, required: !q.required }));
    expect((await api().put(`/api/items/${OPEN_HOUSE.id}/form`, { title: 'Open House 2026', description: '', version: 1, questions: flipped })).status).toBe(200);
    const { sitting } = await json<{ sitting: Sitting }>(await start(OPEN_HOUSE.id));
    const snap = JSON.parse((await sittingRow(sitting.id))!.questions_snapshot_json as string) as { required: boolean }[];
    expect(snap.map((q) => q.required)).toEqual(eventQuestions.map((q) => !q.required));
  });

  it('US-047-AC1: questions remain after Stop and are snapshotted again at the next Start', async () => {
    const first = (await json<{ sitting: Sitting }>(await start(OPEN_HOUSE.id))).sitting;
    expect((await stop(OPEN_HOUSE.id, at('2026-12-01T12:00:00Z'))).status).toBe(200);
    const form = (await json<{ form: { questions: { id: string; text: string }[] } }>(await api().get(`/api/items/${OPEN_HOUSE.id}`))).form;
    expect(form.questions.map((q) => q.text)).toEqual(eventQuestions.map((q) => q.text));
    const second = (await json<{ sitting: Sitting }>(await start(OPEN_HOUSE.id, at('2026-12-01T13:00:00Z')))).sitting;
    expect(second.id).not.toBe(first.id);
    const a = (await sittingRow(first.id))!.questions_snapshot_json;
    const b = (await sittingRow(second.id))!.questions_snapshot_json;
    expect(JSON.parse(b as string)).toEqual(JSON.parse(a as string));
    expect((JSON.parse(b as string) as { id: string }[]).map((q) => q.id)).toEqual(form.questions.map((q) => q.id));
  });
});

describe('US-022 stop a session', () => {
  it('US-022-AC1: stop sets stopped_at and stop_reason "host", returns 200, and status becomes not_open', async () => {
    expect(await itemStatus(CONTRACTS.id)).toBe('open');
    const later = TEST_NOW + 45 * 60_000;
    const res = await stop(CONTRACTS.id, { clock: fixedClock(later) });
    expect(res.status).toBe(200);
    const { sitting } = await json<{ sitting: Sitting }>(res);
    expect(sitting).toMatchObject({ id: CONTRACTS_OPEN_SITTING, stoppedAt: later, stopReason: 'host' });
    expect(await sittingRow(CONTRACTS_OPEN_SITTING)).toMatchObject({ stopped_at: later, stop_reason: 'host' });
    expect(await itemStatus(CONTRACTS.id)).toBe('not_open');
  });

  it('US-022-AC2: stop on a stopped item returns 200 and changes nothing', async () => {
    const before = [await snapshot(db, SITTINGS), await snapshot(db, JOBS)];
    const res = await stop(BUSINESS.id);
    expect(res.status).toBe(200);
    expect([await snapshot(db, SITTINGS), await snapshot(db, JOBS)]).toEqual(before);
    const never = await stop(ECONOMICS.id);
    expect(never.status).toBe(200);
    expect(await json(never)).toEqual({ sitting: null });
    expect([await snapshot(db, SITTINGS), await snapshot(db, JOBS)]).toEqual(before);
  });

  it('US-022-AC4: stop does not cancel queued sheet writes', async () => {
    const before = [await snapshot(db, SUBMISSIONS), await snapshot(db, JOBS)];
    expect((before[0] as unknown[]).length).toBe(1);
    expect((await stop(CONTRACTS.id)).status).toBe(200);
    expect([await snapshot(db, SUBMISSIONS), await snapshot(db, JOBS)]).toEqual(before);
  });
});

describe('US-023 two laptops press Start or Stop together', () => {
  it('US-023-AC1: two concurrent starts on a stopped item create exactly one sitting and both responses carry its id', async () => {
    let arrived = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    // Both requests pass the key check before either handler runs.
    const afterKeyCheck = async () => {
      arrived += 1;
      if (arrived === 2) release();
      await gate;
    };
    const [a, b] = await Promise.all([start(ECONOMICS.id, { hooks: { afterKeyCheck } }), start(ECONOMICS.id, { hooks: { afterKeyCheck } })]);
    expect([a.status, b.status]).toEqual([200, 200]);
    const [sa, sb] = [(await json<{ sitting: Sitting }>(a)).sitting, (await json<{ sitting: Sitting }>(b)).sitting];
    expect(sa.id).toBe(sb.id);
    const rows = await db.prepare('SELECT id FROM sittings WHERE item_id = ?').bind(ECONOMICS.id).all<{ id: string }>();
    expect(rows.results.map((r) => r.id)).toEqual([sa.id]);
    expect(await jobsFor(sa.id)).toHaveLength(1);
  });

  it('US-023-AC2: interleaved starts and stops never leave two open sittings or a sitting stopped before it started', async () => {
    // Laptop clocks disagree: the stops carry earlier times than the starts.
    await start(ECONOMICS.id, { clock: fixedClock(TEST_NOW + 1000) });
    await stop(ECONOMICS.id, { clock: fixedClock(TEST_NOW) });
    const skewed = await db.prepare('SELECT started_at, stopped_at FROM sittings WHERE item_id = ?').bind(ECONOMICS.id).first<{ started_at: number; stopped_at: number }>();
    expect(skewed!.stopped_at).toBeGreaterThanOrEqual(skewed!.started_at);
    for (let round = 1; round <= 4; round++) {
      const base = TEST_NOW + round * HOUR;
      await Promise.all([
        start(ECONOMICS.id, { clock: fixedClock(base + 1000) }),
        stop(ECONOMICS.id, { clock: fixedClock(base) }),
        start(ECONOMICS.id, { clock: fixedClock(base + 2000) }),
        stop(ECONOMICS.id, { clock: fixedClock(base + 500) }),
        start(ECONOMICS.id, { clock: fixedClock(base + 3000) }),
      ]);
      const open = await db.prepare('SELECT COUNT(*) AS n FROM sittings WHERE item_id = ? AND stopped_at IS NULL').bind(ECONOMICS.id).first<{ n: number }>();
      expect(open!.n).toBeLessThanOrEqual(1);
      const bad = await db.prepare('SELECT COUNT(*) AS n FROM sittings WHERE stopped_at < started_at').first<{ n: number }>();
      expect(bad!.n).toBe(0);
    }
    const total = await db.prepare('SELECT COUNT(*) AS n FROM sittings WHERE item_id = ?').bind(ECONOMICS.id).first<{ n: number }>();
    expect(total!.n).toBeGreaterThan(1);
  });
});

describe('US-025 each sitting gets a dated tab name', () => {
  it('US-025-AC1: a first sitting started 2026-12-01T11:30:00Z gets "1 Dec 2026"', async () => {
    const { sitting } = await json<{ sitting: Sitting }>(await start(ECONOMICS.id, at('2026-12-01T11:30:00Z')));
    expect(sitting.tabTitle).toBe('1 Dec 2026');
    expect((await sittingRow(sitting.id))!.tab_title).toBe('1 Dec 2026');
  });

  it('US-025-AC2: the second and third sittings on the same SGT date get "(2)" and "(3)", counting auto-stopped sittings', async () => {
    // AUTO_TODAY already holds an auto-stopped sitting from 1 Dec 2026 SGT.
    const second = (await json<{ sitting: Sitting }>(await start(AUTO_TODAY, at('2026-12-01T11:30:00Z')))).sitting;
    expect(second.tabTitle).toBe('1 Dec 2026 (2)');
    await stop(AUTO_TODAY, at('2026-12-01T12:00:00Z'));
    const third = (await json<{ sitting: Sitting }>(await start(AUTO_TODAY, at('2026-12-01T13:00:00Z')))).sitting;
    expect(third.tabTitle).toBe('1 Dec 2026 (3)');
    expect((await sittingRow(third.id))!.tab_title).toBe('1 Dec 2026 (3)');
  });

  it('US-025-AC3: 2026-12-01T15:59:59Z is still "1 Dec 2026"; 2026-12-01T16:30:00Z is "2 Dec 2026"', async () => {
    const late = (await json<{ sitting: Sitting }>(await start(ECONOMICS.id, at('2026-12-01T15:59:59Z')))).sitting;
    expect(late.tabTitle).toBe('1 Dec 2026');
    await stop(ECONOMICS.id, at('2026-12-01T16:10:00Z'));
    const next = (await json<{ sitting: Sitting }>(await start(ECONOMICS.id, at('2026-12-01T16:30:00Z')))).sitting;
    expect(next.tabTitle).toBe('2 Dec 2026');
  });
});

describe('US-009 rotation', () => {
  it('US-009-AC3: open sittings are unaffected by a key rotation', async () => {
    const NEW_KEY = 'M3R4T7X9K2P5W8Q1';
    const before = await snapshot(db, SITTINGS);
    const rotated = await api().post('/api/workspace/rotate', { newKey: NEW_KEY });
    expect(rotated.status).toBe(200);
    expect(await snapshot(db, SITTINGS)).toEqual(before);
    // The old key no longer works; the sitting is still open for phones and for the new key.
    expect((await api().get(`/api/items/${CONTRACTS.id}/live`)).status).toBe(401);
    const submitted = await phone('MN4K7Q').post('/api/public/items/MN4K7Q/submissions', {
      submissionId: 'f'.repeat(32),
      sittingId: CONTRACTS_OPEN_SITTING,
      text: 'Still open after the rotation?',
    });
    expect(submitted.status).toBe(201);
    const live = await host(NEW_KEY).get(`/api/items/${CONTRACTS.id}/live`);
    expect(live.status).toBe(200);
    expect(await json(live)).toMatchObject({ open: true, sitting: { id: CONTRACTS_OPEN_SITTING, stoppedAt: null } });
    // Restore the fixture key for the other tests in this file.
    await host(NEW_KEY).post('/api/workspace/rotate', { newKey: KEY_NORMALISED });
  });
});
