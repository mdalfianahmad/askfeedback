// Area B relay routes: list (US-012), create (US-013, US-014), rename (US-015), archive (US-016), delete (US-017).
import { env } from 'cloudflare:test';
import { CODE_ALPHABET, itemCreateBody, itemPatchBody } from '@askfeedback/shared';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { KEY_NORMALISED, TEST_NOW, homeItems } from '../../../fixtures/index.ts';
import { homeFixture, workspaceFixture } from '../../../fixtures/seed.ts';
import type { SeedFixture } from '../../../fixtures/seed.ts';
import { fixedClock, host, json, resetTables, seedAsOwner, snapshot } from './helpers.ts';
import type { CallOptions } from './helpers.ts';

const db = env.DB;
const ITEM_TABLES = ['sheet_jobs', 'submissions', 'sittings', 'form_questions', 'items'];
const ITEMS = 'SELECT id, kind, name, code, form_title, form_description, form_version, archived_at, deleted_at, updated_at FROM items ORDER BY id';
const JOBS = 'SELECT id, item_id, sitting_id, kind, status, attempts FROM sheet_jobs ORDER BY id';
const SITTINGS = 'SELECT id, item_id, stopped_at, name_snapshot FROM sittings ORDER BY id';
const CODE_RE = new RegExp(`^[${CODE_ALPHABET}]{6}$`);
const ID_RE = /^it_[0-9a-hjkmnp-tv-z]{20}$/;

const ITEM_KEYS = [
  'archived', 'code', 'createdAt', 'id', 'kind', 'lastRunAt', 'name', 'questionCount', 'sittingsCount', 'spreadsheetState',
  'spreadsheetUrl', 'status', 'submissionsCount',
];

interface ApiItem {
  id: string;
  kind: string;
  name: string;
  code: string;
  status: string;
  archived: boolean;
  sittingsCount: number;
  submissionsCount: number;
  questionCount: number;
  lastRunAt: number | null;
  spreadsheetUrl: string | null;
  spreadsheetState: string;
  createdAt: number;
  form?: { title: string; description: string; version: number; questions: unknown[] };
}
type ErrorBody = { error: { code: string; message: string; detail?: unknown } };

const api = (opts: CallOptions = {}) => host(KEY_NORMALISED, opts);
const byName = (name: string) => homeItems.find((i) => i.name === name)!;
const CONTRACTS = byName('Contracts 101, Tuesday evening'); // open class MN4K7Q
const BUSINESS = byName('Business Law, Thursday'); // not open
const ECONOMICS = byName('Introduction to Economics'); // never run

/** An archived class and a deleted event, beside the six B1 items. */
const extras: SeedFixture = {
  name: 'archived-and-deleted',
  statements: [
    {
      sql: `INSERT INTO items (id, kind, name, code, form_version, spreadsheet_state, archived_at, created_at, updated_at)
            VALUES ('it_aaaaaaaaaaaaaaaaaaa7', 'class', 'Archived Seminar', 'AR7CHV', 1, 'ready', ?, ?, ?)`,
      params: [TEST_NOW - 1000, TEST_NOW - 5000, TEST_NOW - 1000],
    },
    {
      sql: `INSERT INTO items (id, kind, name, code, form_title, form_description, form_version, spreadsheet_state, deleted_at, created_at, updated_at)
            VALUES ('it_aaaaaaaaaaaaaaaaaaa8', 'event', 'Deleted Picnic', 'DE1ETD', 'Deleted Picnic', '', 1, 'ready', ?, ?, ?)`,
      params: [TEST_NOW - 1000, TEST_NOW - 4000, TEST_NOW - 1000],
    },
  ],
};

beforeAll(async () => {
  await resetTables(db, ['workspace', 'rate_counters']);
  await seedAsOwner(db, workspaceFixture());
});

describe('US-012 Home lists classes and events with status', () => {
  beforeEach(async () => {
    await resetTables(db, ITEM_TABLES);
    await seedAsOwner(db, homeFixture());
    await seedAsOwner(db, extras);
  });

  it('US-012-AC1: lists non-deleted, non-archived items with the SC-9 fields, open first, then lastRunAt newest, never-run last by createdAt newest', async () => {
    const res = await api().get('/api/items');
    expect(res.status).toBe(200);
    const body = await json<{ items: ApiItem[]; archivedCount: number }>(res);
    expect(Object.keys(body).sort()).toEqual(['archivedCount', 'items']);
    expect(body.archivedCount).toBe(1);
    expect(body.items.map((i) => i.name)).toEqual([
      'Contracts 101, Tuesday evening', // open, last run 25 Nov
      'Annual Community Dinner', // open, last run 20 Nov
      'Business Law, Thursday', // 26 Nov SGT
      'Open House 2026', // 8 Nov
      'Volunteer Training Day', // never run, created later
      'Introduction to Economics', // never run, created earlier
    ]);
    for (const item of body.items) expect(Object.keys(item).sort(), item.name).toEqual(ITEM_KEYS);

    const contracts = body.items[0]!;
    expect(contracts).toMatchObject({
      id: CONTRACTS.id,
      kind: 'class',
      code: 'MN4K7Q',
      status: 'open',
      archived: false,
      sittingsCount: 6,
      submissionsCount: 84,
      questionCount: 0,
      lastRunAt: CONTRACTS.lastRunAt,
      spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/fake-sheet-mn4k7q/edit',
      spreadsheetState: 'ready',
    });
    expect(typeof contracts.createdAt).toBe('number');
    expect(body.items.find((i) => i.code === 'RT8W3H')).toMatchObject({ kind: 'event', status: 'open', questionCount: 5, sittingsCount: 2 });
    expect(body.items.find((i) => i.name === ECONOMICS.name)).toMatchObject({ status: 'not_open', lastRunAt: null, sittingsCount: 0, submissionsCount: 0 });
    expect(body.items.map((i) => i.name)).not.toContain('Archived Seminar');
    expect(body.items.map((i) => i.name)).not.toContain('Deleted Picnic');
  });

  it('US-012-AC1: ?archived=1 lists the archived items only', async () => {
    const body = await json<{ items: ApiItem[]; archivedCount: number }>(await api().get('/api/items?archived=1'));
    expect(body.items.map((i) => i.name)).toEqual(['Archived Seminar']);
    expect(body.items[0]!.archived).toBe(true);
    expect(body.archivedCount).toBe(1);
  });

  it('US-012-AC2: submissionsCount is the sum of sittings.submission_count, unaffected by purged submission rows', async () => {
    // The seed holds sittings with counts and no submission rows, as after the SC-14 purge.
    const rows = await db.prepare('SELECT COUNT(*) AS n FROM submissions').first<{ n: number }>();
    expect(rows!.n).toBe(0);
    const body = await json<{ items: ApiItem[] }>(await api().get('/api/items'));
    const expected = Object.fromEntries(homeItems.map((i) => [i.name, i.submissionsCount]));
    for (const item of body.items) expect(item.submissionsCount, item.name).toBe(expected[item.name]);
    expect(body.items.find((i) => i.name === 'Open House 2026')!.submissionsCount).toBe(112);
  });
});

describe('US-013 create a class or event', () => {
  beforeEach(async () => {
    await resetTables(db, ITEM_TABLES);
  });

  it('US-013-AC3: POST /api/items {kind:"class"} returns 201 with an SC-1 code, status not_open, and one create_spreadsheet job', async () => {
    const res = await api().post('/api/items', { kind: 'class', name: 'Contracts 101, Tuesday evening' });
    expect(res.status).toBe(201);
    const item = await json<ApiItem>(res);
    expect(item).toMatchObject({
      kind: 'class',
      name: 'Contracts 101, Tuesday evening',
      status: 'not_open',
      archived: false,
      sittingsCount: 0,
      submissionsCount: 0,
      questionCount: 0,
      lastRunAt: null,
      spreadsheetUrl: null,
      spreadsheetState: 'pending',
      createdAt: TEST_NOW,
    });
    expect(item.code).toMatch(CODE_RE);
    expect(item.id).toMatch(ID_RE);
    const jobs = (await snapshot(db, JOBS)) as { id: string; item_id: string; kind: string; status: string; sitting_id: null }[];
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ item_id: item.id, kind: 'create_spreadsheet', status: 'pending', sitting_id: null, attempts: 0 });
    expect(jobs[0]!.id).toMatch(/^jb_[0-9a-hjkmnp-tv-z]{20}$/);
  });

  it('US-013-AC4: a new event starts with form title = name, empty description, no questions, version 1', async () => {
    const created = await json<ApiItem>(await api().post('/api/items', { kind: 'event', name: 'Annual Community Dinner' }));
    const res = await api().get(`/api/items/${created.id}`);
    expect(res.status).toBe(200);
    const item = await json<ApiItem>(res);
    expect(item.form).toEqual({ title: 'Annual Community Dinner', description: '', version: 1, questions: [] });
    expect(item.questionCount).toBe(0);
    const row = await db.prepare('SELECT form_title, form_description, form_version FROM items WHERE id = ?').bind(created.id).first();
    expect(row).toEqual({ form_title: 'Annual Community Dinner', form_description: '', form_version: 1 });
    // A class has no form.
    const cls = await json<ApiItem>(await api().post('/api/items', { kind: 'class', name: 'Business Law, Thursday' }));
    expect((await json<ApiItem>(await api().get(`/api/items/${cls.id}`))).form).toBeUndefined();
  });

  describe('code collisions', () => {
    beforeEach(async () => {
      await seedAsOwner(db, homeFixture());
      await seedAsOwner(db, extras); // DE1ETD belongs to a deleted item
    });

    it('US-013-AC5: a colliding code (live or deleted) is regenerated; a stub returning existing codes first proves it', async () => {
      const codes = ['DE1ETD', 'MN4K7Q', 'NEWC0D'];
      let calls = 0;
      const codeGen = () => codes[Math.min(calls++, codes.length - 1)]!;
      const res = await api({ hooks: { codeGen } }).post('/api/items', { kind: 'class', name: 'Fresh Class' });
      expect(res.status).toBe(201);
      expect((await json<ApiItem>(res)).code).toBe('NEWC0D');
      expect(calls).toBe(3);
    });

    it('US-013-AC5: after 5 retries that all collide the request fails and nothing is written', async () => {
      const before = [await snapshot(db, ITEMS), await snapshot(db, JOBS)];
      let calls = 0;
      const codeGen = () => {
        calls += 1;
        return 'MN4K7Q';
      };
      const res = await api({ hooks: { codeGen } }).post('/api/items', { kind: 'class', name: 'Unlucky Class' });
      expect(res.status).toBe(500);
      expect(Object.keys(await json(res))).toEqual(['error']);
      expect(calls).toBe(6);
      expect([await snapshot(db, ITEMS), await snapshot(db, JOBS)]).toEqual(before);
    });
  });

  it('US-013-AC9: item and job are one D1 batch; a fault after the item insert, before the job insert, leaves neither', async () => {
    const res = await api({ hooks: { batchFault: (i) => i === 2 } }).post('/api/items', { kind: 'class', name: 'Faulty Class' });
    expect(res.status).toBe(500);
    expect(await snapshot(db, ITEMS)).toEqual([]);
    expect(await snapshot(db, JOBS)).toEqual([]);
    // Without the fault the same request writes both.
    const ok = await api().post('/api/items', { kind: 'class', name: 'Faulty Class' });
    expect(ok.status).toBe(201);
    expect(await snapshot(db, ITEMS)).toHaveLength(1);
    expect(await snapshot(db, JOBS)).toHaveLength(1);
  });
});

describe('US-014 item names are validated', () => {
  beforeEach(async () => {
    await resetTables(db, ITEM_TABLES);
    await seedAsOwner(db, homeFixture());
    await seedAsOwner(db, extras);
  });

  const create = (kind: string, name: unknown) => api().post('/api/items', { kind, name });

  it('US-014-AC1: names are cleaned per SC-7 and newlines become spaces', async () => {
    const res = await create('class', '  Tafsir\r\nclass\u0007 \n\n\n\nnight  ');
    expect(res.status).toBe(201);
    // \r\n -> \n, BEL removed, four newlines collapse to two, each newline becomes a space.
    expect((await json<ApiItem>(res)).name).toBe('Tafsir class   night');
  });

  it('US-014-AC1: 80 code points is accepted, 81 returns 422 VALIDATION with field name, nothing written', async () => {
    const eighty = '😀'.repeat(80);
    expect(eighty.length).toBe(160); // UTF-16 units; the rule counts code points
    expect((await create('class', eighty)).status).toBe(201);
    const before = await snapshot(db, ITEMS);
    for (const bad of ['a'.repeat(81), '😀'.repeat(81), '', '   ', '\n\n\n', '\u0007\u0008']) {
      const res = await create('class', bad);
      expect(res.status, JSON.stringify(bad)).toBe(422);
      const body = await json<ErrorBody>(res);
      expect(body.error.code).toBe('VALIDATION');
      expect(body.error.detail).toEqual({ field: 'name' });
    }
    expect(await snapshot(db, ITEMS)).toEqual(before);
    expect(await snapshot(db, JOBS)).toHaveLength(1);
  });

  it('US-092-AC6: POST and PATCH /api/items refuse every body the shared schemas refuse', async () => {
    // @covers US-092-AC6
    const before = await snapshot(db, ITEMS);
    for (const body of [{}, { name: 'x' }, { kind: 'class' }, { kind: 'meeting', name: 'x' }, { kind: 'class', name: 'x', extra: 1 }, { kind: 'class', name: 42 }]) {
      expect(itemCreateBody.safeParse(body).success, JSON.stringify(body)).toBe(false);
      expect((await api().post('/api/items', body)).status, JSON.stringify(body)).toBe(422);
    }
    for (const body of [{}, { name: 'a', archived: true }, { archived: 'yes' }, { name: '   ' }, { code: 'ABCDEF' }]) {
      expect(itemPatchBody.safeParse(body).success, JSON.stringify(body)).toBe(false);
      expect((await api().patch(`/api/items/${BUSINESS.id}`, body)).status, JSON.stringify(body)).toBe(422);
    }
    expect(await snapshot(db, ITEMS)).toEqual(before);
  });

  it('US-014-AC2: a name equal ignoring case to another item of the same kind returns 409 NAME_TAKEN; class and event may share', async () => {
    const before = [await snapshot(db, ITEMS), await snapshot(db, JOBS)];
    const taken = await create('class', 'CONTRACTS 101, tuesday EVENING');
    expect(taken.status).toBe(409);
    expect(await json(taken)).toEqual({ error: { code: 'NAME_TAKEN', message: 'A class with this name already exists.' } });
    const takenEvent = await create('event', 'annual community dinner');
    expect(await json(takenEvent)).toEqual({ error: { code: 'NAME_TAKEN', message: 'An event with this name already exists.' } });
    // Archived items count; whitespace cleaning applies before comparing.
    expect((await create('class', '  archived seminar ')).status).toBe(409);
    expect([await snapshot(db, ITEMS), await snapshot(db, JOBS)]).toEqual(before);
    // A class and an event may share a name; a deleted item's name is free.
    expect((await create('event', 'Contracts 101, Tuesday evening')).status).toBe(201);
    expect((await create('event', 'Deleted Picnic')).status).toBe(201);
  });

  it('US-014-AC2: two creates racing with names that differ only in non-ASCII case leave one item', async () => {
    let arrived = 0;
    let release!: () => void;
    const both = new Promise<void>((r) => {
      release = r;
    });
    const afterKeyCheck = async () => {
      arrived += 1;
      if (arrived === 2) release();
      await both;
    };
    const [a, b] = await Promise.all([
      api({ hooks: { afterKeyCheck } }).post('/api/items', { kind: 'class', name: 'Ünterricht' }),
      api({ hooks: { afterKeyCheck } }).post('/api/items', { kind: 'class', name: 'üNTERRICHT' }),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    const rows = await db.prepare(`SELECT COUNT(*) AS n FROM items WHERE name IN ('Ünterricht', 'üNTERRICHT')`).first<{ n: number }>();
    expect(rows!.n).toBe(1);
    expect(await db.prepare(`SELECT COUNT(*) AS n FROM sheet_jobs`).first<{ n: number }>()).toEqual({ n: 1 });
  });

  it('US-014-AC2: case is ignored beyond ASCII', async () => {
    expect((await create('class', 'École du soir')).status).toBe(201);
    expect((await create('class', 'ÉCOLE DU SOIR')).status).toBe(409);
  });
});

describe('US-015 rename a class or event', () => {
  beforeEach(async () => {
    await resetTables(db, ITEM_TABLES);
    await seedAsOwner(db, homeFixture());
    await seedAsOwner(db, extras);
  });

  it('US-015-AC2: PATCH {name} applies US-014 rules, keeps the code, works while open, and leaves name_snapshot alone', async () => {
    const sittingsBefore = await snapshot(db, SITTINGS);
    const clock = fixedClock();
    clock.advance(1000);
    const res = await api({ clock }).patch(`/api/items/${CONTRACTS.id}`, { name: '  Contracts 101,\nTuesday night ' });
    expect(res.status).toBe(200);
    const item = await json<ApiItem>(res);
    expect(item).toMatchObject({ id: CONTRACTS.id, name: 'Contracts 101, Tuesday night', code: 'MN4K7Q', status: 'open' });
    expect(await snapshot(db, SITTINGS)).toEqual(sittingsBefore);
    const row = await db.prepare('SELECT name, code, updated_at FROM items WHERE id = ?').bind(CONTRACTS.id).first();
    expect(row).toEqual({ name: 'Contracts 101, Tuesday night', code: 'MN4K7Q', updated_at: TEST_NOW + 1000 });
  });

  it('US-015-AC2: rename refusals: 81 code points is 422, a taken name is 409, an unknown item is 404; nothing changes', async () => {
    const before = [await snapshot(db, ITEMS), await snapshot(db, JOBS)];
    const long = await api().patch(`/api/items/${CONTRACTS.id}`, { name: 'x'.repeat(81) });
    expect(long.status).toBe(422);
    expect((await json<ErrorBody>(long)).error.detail).toEqual({ field: 'name' });
    const taken = await api().patch(`/api/items/${CONTRACTS.id}`, { name: 'business law, THURSDAY' });
    expect(taken.status).toBe(409);
    expect((await json<ErrorBody>(taken)).error.code).toBe('NAME_TAKEN');
    expect((await api().patch('/api/items/it_zzzzzzzzzzzzzzzzzzzz', { name: 'Nobody' })).status).toBe(404);
    expect((await api().patch('/api/items/it_aaaaaaaaaaaaaaaaaaa8', { name: 'Undeleted' })).status).toBe(404);
    expect([await snapshot(db, ITEMS), await snapshot(db, JOBS)]).toEqual(before);
  });

  it('US-015-AC3: a successful rename inserts exactly one rename_spreadsheet job; a case-only rename of itself is allowed', async () => {
    const res = await api().patch(`/api/items/${BUSINESS.id}`, { name: 'business law, thursday' });
    expect(res.status).toBe(200);
    const jobs = (await snapshot(db, JOBS)) as { item_id: string; kind: string; status: string }[];
    expect(jobs).toEqual([expect.objectContaining({ item_id: BUSINESS.id, kind: 'rename_spreadsheet', status: 'pending', sitting_id: null })]);
    // Saving the same name again is not a rename: no second job.
    expect((await api().patch(`/api/items/${BUSINESS.id}`, { name: 'business law, thursday' })).status).toBe(200);
    expect(await snapshot(db, JOBS)).toHaveLength(1);
  });

  it('US-015-AC3: rename and job are one batch; a fault after the rename, before the job insert, leaves neither', async () => {
    const before = [await snapshot(db, ITEMS), await snapshot(db, JOBS)];
    const res = await api({ hooks: { batchFault: (i) => i === 2 } }).patch(`/api/items/${BUSINESS.id}`, { name: 'Business Law, Friday' });
    expect(res.status).toBe(500);
    expect([await snapshot(db, ITEMS), await snapshot(db, JOBS)]).toEqual(before);
  });
});

describe('US-016 archive and unarchive', () => {
  beforeEach(async () => {
    await resetTables(db, ITEM_TABLES);
    await seedAsOwner(db, homeFixture()); // MN4K7Q and RT8W3H have open sittings
  });

  it('US-016-AC2: archiving an item with an open sitting returns 409 SESSION_OPEN and changes nothing', async () => {
    const before = await snapshot(db, ITEMS);
    const res = await api().patch(`/api/items/${CONTRACTS.id}`, { archived: true });
    expect(res.status).toBe(409);
    expect((await json<ErrorBody>(res)).error.code).toBe('SESSION_OPEN');
    expect(await snapshot(db, ITEMS)).toEqual(before);
  });

  it('US-016-AC2: archiving an item with no open sitting succeeds and moves it off Home', async () => {
    const clock = fixedClock();
    const res = await api({ clock }).patch(`/api/items/${BUSINESS.id}`, { archived: true });
    expect(res.status).toBe(200);
    expect((await json<ApiItem>(res)).archived).toBe(true);
    const home = await json<{ items: ApiItem[]; archivedCount: number }>(await api().get('/api/items'));
    expect(home.items.map((i) => i.id)).not.toContain(BUSINESS.id);
    expect(home.archivedCount).toBe(1);
    const row = await db.prepare('SELECT archived_at FROM items WHERE id = ?').bind(BUSINESS.id).first();
    expect(row).toEqual({ archived_at: TEST_NOW });
  });

  it('US-016-AC6: PATCH {archived:false} restores the item with its sittings and counts', async () => {
    const original = (await json<{ items: ApiItem[] }>(await api().get('/api/items'))).items.find((i) => i.id === BUSINESS.id)!;
    expect((await api().patch(`/api/items/${BUSINESS.id}`, { archived: true })).status).toBe(200);
    const sittingsWhileArchived = await snapshot(db, SITTINGS);
    const res = await api().patch(`/api/items/${BUSINESS.id}`, { archived: false });
    expect(res.status).toBe(200);
    const restored = (await json<{ items: ApiItem[]; archivedCount: number }>(await api().get('/api/items')));
    expect(restored.archivedCount).toBe(0);
    expect(restored.items.find((i) => i.id === BUSINESS.id)).toEqual(original);
    expect(await snapshot(db, SITTINGS)).toEqual(sittingsWhileArchived);
  });
});

describe('US-017 delete a class or event', () => {
  beforeEach(async () => {
    await resetTables(db, ITEM_TABLES);
    await seedAsOwner(db, homeFixture());
  });

  it('US-017-AC2: DELETE sets deleted_at and returns 204', async () => {
    const clock = fixedClock();
    clock.advance(2000);
    const res = await api({ clock }).del(`/api/items/${BUSINESS.id}`);
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
    const row = await db.prepare('SELECT deleted_at, code FROM items WHERE id = ?').bind(BUSINESS.id).first();
    expect(row).toEqual({ deleted_at: TEST_NOW + 2000, code: 'HB3X9P' });
    expect((await api().get(`/api/items/${BUSINESS.id}`)).status).toBe(404);
    expect((await api().del(`/api/items/${BUSINESS.id}`)).status).toBe(404);
    const home = await json<{ items: ApiItem[] }>(await api().get('/api/items'));
    expect(home.items.map((i) => i.id)).not.toContain(BUSINESS.id);
  });

  it('US-017-AC2: DELETE with an open sitting returns 409 SESSION_OPEN and changes nothing', async () => {
    const before = await snapshot(db, ITEMS);
    const res = await api().del(`/api/items/${CONTRACTS.id}`);
    expect(res.status).toBe(409);
    expect((await json<ErrorBody>(res)).error.code).toBe('SESSION_OPEN');
    expect(await snapshot(db, ITEMS)).toEqual(before);
    expect((await api().del('/api/items/it_zzzzzzzzzzzzzzzzzzzz')).status).toBe(404);
  });

  it('US-017-AC5: after deletion the name may be reused by a new item of the same kind', async () => {
    expect((await api().post('/api/items', { kind: 'class', name: BUSINESS.name })).status).toBe(409);
    expect((await api().del(`/api/items/${BUSINESS.id}`)).status).toBe(204);
    const res = await api().post('/api/items', { kind: 'class', name: BUSINESS.name });
    expect(res.status).toBe(201);
    expect((await json<ApiItem>(res)).code).not.toBe('HB3X9P');
  });
});
