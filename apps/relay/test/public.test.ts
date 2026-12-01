// Area L public routes: GET /api/public/items/:code and POST …/submissions.
// US-005-AC4, US-016-AC5, US-017-AC3, US-022-AC3, US-061-AC1, US-067-AC2/AC4, US-074-AC1..AC5, US-092-AC6.
import { env } from 'cloudflare:test';
import { submissionBody } from '@askfeedback/shared';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CLASS_CODE, EVENT_CODE, KEY_NORMALISED, TEST_NOW, eventQuestions, homeItems } from '../../../fixtures/index.ts';
import { homeFixture, workspaceFixture } from '../../../fixtures/seed.ts';
import type { SeedFixture } from '../../../fixtures/seed.ts';
import { host, json, phone, rawFetch, resetTables, seedAsOwner, snapshot } from './helpers.ts';
import type { CallOptions } from './helpers.ts';

const db = env.DB;
const ITEM_TABLES = ['sheet_jobs', 'submissions', 'sittings', 'form_questions', 'items', 'rate_counters'];
const SUBMISSIONS = 'SELECT * FROM submissions ORDER BY seq';
const SITTINGS = 'SELECT * FROM sittings ORDER BY id';

const byName = (name: string) => homeItems.find((i) => i.name === name)!;
const CONTRACTS = byName('Contracts 101, Tuesday evening'); // open class MN4K7Q
const BUSINESS = byName('Business Law, Thursday'); // stopped class HB3X9P
const OPEN_HOUSE = byName('Open House 2026'); // stopped event QW5E8N
const CONTRACTS_SITTING = 'st_mn4k7q00000000000006';
const DINNER_SITTING = 'st_rt8w3h00000000000002';
const ARCHIVED_CODE = 'AR7CHV';
/** High-volume tests (dozens to hundreds of sequential requests) need more than the 5 s default on CI runners. */
const HEAVY_TIMEOUT_MS = 30_000;

const [ENJOY, HEARD, PARTS, CHANGE, NAME] = eventQuestions.map((q) => q.id) as [string, string, string, string, string];
const VALID_ANSWERS = { [ENJOY]: 'The food', [HEARD]: 'Friend or family', [PARTS]: ['Silent auction', 'Dinner'], [CHANGE]: '', [NAME]: '' };

type ErrorBody = { error: { code: string; message: string; detail?: unknown } };

let n = 0;
/** A fresh 32-hex submission id per call. */
const sid = () => (++n).toString(16).padStart(32, 'a');
/** A fresh device per call, so per-device limits never interfere with non-rate tests. */
const device = () => (n + 1000).toString(16).padStart(32, 'd');
const phoneFor = (code: string, opts: CallOptions & { deviceId?: string } = {}) => phone(code, { deviceId: device(), ...opts });
const view = (code: string) => phoneFor(code).get(`/api/public/items/${code}`);
const submit = (code: string, body: unknown, opts: CallOptions & { deviceId?: string } = {}) =>
  phoneFor(code, opts).post(`/api/public/items/${code}/submissions`, body);
const api = () => host(KEY_NORMALISED);

/** POST a raw body string to the submission route as a phone. */
const submitRaw = (code: string, rawBody: string) =>
  rawFetch('POST', `/api/public/items/${code}/submissions`, {
    rawBody,
    address: '198.51.100.20',
    headers: { 'Content-Type': 'application/json', 'X-Device-Id': device() },
  });

const archived: SeedFixture = {
  name: 'archived',
  statements: [
    {
      sql: `INSERT INTO items (id, kind, name, code, form_version, spreadsheet_state, archived_at, created_at, updated_at)
            VALUES ('it_archivedclass000001', 'class', 'Archived Seminar', ?, 1, 'ready', ?, ?, ?)`,
      params: [ARCHIVED_CODE, TEST_NOW - 1000, TEST_NOW - 5000, TEST_NOW - 1000],
    },
  ],
};

beforeAll(async () => {
  await resetTables(db, ['workspace']);
  await seedAsOwner(db, workspaceFixture());
});

beforeEach(async () => {
  await resetTables(db, ITEM_TABLES);
  await seedAsOwner(db, homeFixture());
  await seedAsOwner(db, archived);
});

const sittingRow = (id: string) => db.prepare('SELECT next_row, submission_count FROM sittings WHERE id = ?').bind(id).first<{ next_row: number; submission_count: number }>();

describe('GET /api/public/items/:code', () => {
  it('US-005-AC4: a class returns exactly kind, name, open, sittingId; no ids, URLs, counts or other codes', async () => {
    const res = await view(CLASS_CODE);
    expect(res.status).toBe(200);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
    const text = await res.text();
    const body = JSON.parse(text) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(['kind', 'name', 'open', 'sittingId']);
    expect(body).toEqual({ kind: 'class', name: 'Contracts 101, Tuesday evening', open: true, sittingId: CONTRACTS_SITTING });
    expect(text).not.toContain(CONTRACTS.id);
    expect(text).not.toContain('docs.google.com');
    expect(text).not.toContain('fake-sheet');
    for (const other of homeItems.filter((i) => i.code !== CLASS_CODE)) expect(text).not.toContain(other.code);
    // SC-1: lowercase input is uppercased before lookup.
    expect((await view(CLASS_CODE.toLowerCase())).status).toBe(200);
  });

  it('US-005-AC4: an event adds form {title, description, questions} from the open sitting snapshot, and nothing else', async () => {
    const res = await view(EVENT_CODE);
    const body = await json<Record<string, unknown>>(res);
    expect(Object.keys(body).sort()).toEqual(['form', 'kind', 'name', 'open', 'sittingId']);
    expect(body).toEqual({
      kind: 'event',
      name: 'Annual Community Dinner',
      open: true,
      sittingId: DINNER_SITTING,
      form: { title: 'Annual Community Dinner', description: '', questions: eventQuestions },
    });
    const closed = await json<Record<string, unknown>>(await view('QW5E8N'));
    expect(closed).toMatchObject({ kind: 'event', open: false, sittingId: null });
    expect(Object.keys(closed.form as object).sort()).toEqual(['description', 'questions', 'title']);
  });

  it('US-016-AC5: an archived code returns 200 with open:false', async () => {
    const res = await view(ARCHIVED_CODE);
    expect(res.status).toBe(200);
    expect(await json(res)).toEqual({ kind: 'class', name: 'Archived Seminar', open: false, sittingId: null });
  });

  it('US-017-AC3: a deleted code returns 404 NOT_FOUND on the phone route and the host GET returns 404', async () => {
    expect((await api().del(`/api/items/${BUSINESS.id}`)).status).toBe(204);
    const res = await view(BUSINESS.code);
    expect(res.status).toBe(404);
    expect((await json<ErrorBody>(res)).error.code).toBe('NOT_FOUND');
    expect((await api().get(`/api/items/${BUSINESS.id}`)).status).toBe(404);
    expect((await submit(BUSINESS.code, { submissionId: sid(), sittingId: 'st_x', text: 'Hi?' })).status).toBe(404);
  });
});

describe('POST /api/public/items/:code/submissions', () => {
  it('US-022-AC3: after Stop, public GET returns open:false and submissions return 409 SESSION_CLOSED', async () => {
    expect((await api().post(`/api/items/${CONTRACTS.id}/session/stop`)).status).toBe(200);
    expect(await json(await view(CLASS_CODE))).toMatchObject({ open: false, sittingId: null });
    const before = await snapshot(db, SUBMISSIONS);
    const res = await submit(CLASS_CODE, { submissionId: sid(), sittingId: CONTRACTS_SITTING, text: 'Too late?' });
    expect(res.status).toBe(409);
    expect((await json<ErrorBody>(res)).error.code).toBe('SESSION_CLOSED');
    expect((await submit('QW5E8N', { submissionId: sid(), sittingId: 'st_x', answers: {} })).status).toBe(409);
    expect(await snapshot(db, SUBMISSIONS)).toEqual(before);
  });

  it('a class question is stored in the open sitting at next_row with 201 {status:"received"}', async () => {
    const res = await submit(CLASS_CODE, { submissionId: sid(), sittingId: CONTRACTS_SITTING, text: 'Is silence acceptance?' });
    expect(res.status).toBe(201);
    expect(await json(res)).toEqual({ status: 'received' });
    const row = await db.prepare('SELECT * FROM submissions').first<Record<string, unknown>>();
    expect(row).toMatchObject({ sitting_id: CONTRACTS_SITTING, item_id: CONTRACTS.id, received_at: TEST_NOW, row_number: 16, hidden: 0, sheet_status: 'pending' });
    expect(JSON.parse(row!.payload_json as string)).toEqual({ text: 'Is silence acceptance?' });
    expect(await sittingRow(CONTRACTS_SITTING)).toEqual({ next_row: 17, submission_count: 15 });
  });

  it('US-061-AC1: an event submission for another sitting returns 409 FORM_CHANGED; a class one is accepted into the open sitting', async () => {
    const before = await snapshot(db, SUBMISSIONS);
    const res = await submit(EVENT_CODE, { submissionId: sid(), sittingId: 'st_rt8w3h00000000000001', answers: VALID_ANSWERS });
    expect(res.status).toBe(409);
    expect((await json<ErrorBody>(res)).error.code).toBe('FORM_CHANGED');
    expect(await snapshot(db, SUBMISSIONS)).toEqual(before);
    expect((await submit(EVENT_CODE, { submissionId: sid(), sittingId: DINNER_SITTING, answers: VALID_ANSWERS })).status).toBe(201);

    const cls = await submit(CLASS_CODE, { submissionId: sid(), sittingId: 'st_someoldsitting0000', text: 'Old page, still fine?' });
    expect(cls.status).toBe(201);
    const row = await db.prepare(`SELECT sitting_id FROM submissions WHERE item_id = ?`).bind(CONTRACTS.id).first<{ sitting_id: string }>();
    expect(row!.sitting_id).toBe(CONTRACTS_SITTING);
  });
});

describe('US-074 server-side input validation', () => {
  it('US-074-AC1: class text is cleaned per SC-7; empty after cleaning is 422; 300 code points accepted; 301 is 422 {field:"text", rule:"max", limit:300}', async () => {
    expect((await submit(CLASS_CODE, { submissionId: sid(), sittingId: CONTRACTS_SITTING, text: '  a\r\n\n\n\nb\u0007 ' })).status).toBe(201);
    const stored = await db.prepare('SELECT payload_json FROM submissions ORDER BY seq DESC').first<{ payload_json: string }>();
    expect(JSON.parse(stored!.payload_json)).toEqual({ text: 'a\n\nb' });

    const before = await snapshot(db, SUBMISSIONS);
    const empty = await submit(CLASS_CODE, { submissionId: sid(), sittingId: CONTRACTS_SITTING, text: ' \r\n\u0007 ' });
    expect(empty.status).toBe(422);
    expect((await json<ErrorBody>(empty)).error).toMatchObject({ code: 'VALIDATION', detail: { field: 'text', rule: 'min', limit: 1 } });
    const long = await submit(CLASS_CODE, { submissionId: sid(), sittingId: CONTRACTS_SITTING, text: '😀'.repeat(301) });
    expect(long.status).toBe(422);
    expect((await json<ErrorBody>(long)).error).toEqual({ code: 'VALIDATION', message: expect.any(String), detail: { field: 'text', rule: 'max', limit: 300 } });
    expect(await snapshot(db, SUBMISSIONS)).toEqual(before);

    expect((await submit(CLASS_CODE, { submissionId: sid(), sittingId: CONTRACTS_SITTING, text: '😀'.repeat(300) })).status).toBe(201);
  });

  it('US-074-AC2: event answers return 422 for unknown question, option not offered, missing required, over-long text, wrong JSON type', async () => {
    const before = [await snapshot(db, SUBMISSIONS), await snapshot(db, SITTINGS)];
    const cases: [Record<string, unknown>, Record<string, unknown>][] = [
      [{ ...VALID_ANSWERS, fq_unknownquestion00001: 'x' }, { field: 'answers.fq_unknownquestion00001', rule: 'unknown_question' }],
      [{ ...VALID_ANSWERS, [HEARD]: 'Television' }, { field: `answers.${HEARD}`, rule: 'not_an_option' }],
      [{ ...VALID_ANSWERS, [PARTS]: ['Dinner', 'Karaoke'] }, { field: `answers.${PARTS}`, rule: 'not_an_option' }],
      [{ ...VALID_ANSWERS, [PARTS]: ['Dinner', 'Dinner', 'Performance', 'Silent auction'] }, { field: `answers.${PARTS}`, rule: 'duplicate_option' }],
      [{ ...VALID_ANSWERS, [HEARD]: '' }, { field: `answers.${HEARD}`, rule: 'required' }],
      [{ [ENJOY]: 'Only this' }, { field: `answers.${HEARD}`, rule: 'required' }],
      [{ ...VALID_ANSWERS, [NAME]: 'x'.repeat(301) }, { field: `answers.${NAME}`, rule: 'max', limit: 300 }],
      [{ ...VALID_ANSWERS, [CHANGE]: 'x'.repeat(2001) }, { field: `answers.${CHANGE}`, rule: 'max', limit: 2000 }],
      [{ ...VALID_ANSWERS, [PARTS]: 'Dinner' }, { field: `answers.${PARTS}`, rule: 'type' }],
      [{ ...VALID_ANSWERS, [HEARD]: ['Other'] }, { field: `answers.${HEARD}`, rule: 'type' }],
    ];
    for (const [answers, detail] of cases) {
      const res = await submit(EVENT_CODE, { submissionId: sid(), sittingId: DINNER_SITTING, answers });
      expect(res.status, JSON.stringify(detail)).toBe(422);
      expect((await json<ErrorBody>(res)).error, JSON.stringify(detail)).toMatchObject({ code: 'VALIDATION', detail });
    }
    // Number values are refused by the shared body schema itself.
    const num = await submit(EVENT_CODE, { submissionId: sid(), sittingId: DINNER_SITTING, answers: { ...VALID_ANSWERS, [NAME]: 7 } });
    expect(num.status).toBe(422);
    expect([await snapshot(db, SUBMISSIONS), await snapshot(db, SITTINGS)]).toEqual(before);

    // The limits themselves are accepted, and the stored answers are normalised.
    const ok = await submit(EVENT_CODE, { submissionId: sid(), sittingId: DINNER_SITTING, answers: { ...VALID_ANSWERS, [NAME]: 'n'.repeat(300), [CHANGE]: 'c'.repeat(2000) } });
    expect(ok.status).toBe(201);
    const stored = await db.prepare('SELECT payload_json FROM submissions ORDER BY seq DESC').first<{ payload_json: string }>();
    expect(JSON.parse(stored!.payload_json)).toEqual({ answers: { ...VALID_ANSWERS, [PARTS]: ['Dinner', 'Silent auction'], [NAME]: 'n'.repeat(300), [CHANGE]: 'c'.repeat(2000) } });
  });

  it('US-074-AC2: a class body with answers or an event body with text is refused with 422', async () => {
    expect((await submit(CLASS_CODE, { submissionId: sid(), sittingId: CONTRACTS_SITTING, answers: {} })).status).toBe(422);
    expect((await submit(EVENT_CODE, { submissionId: sid(), sittingId: DINNER_SITTING, text: 'Hello?' })).status).toBe(422);
  });

  it('US-074-AC3: a submissionId that is not 32 lowercase hex characters returns 422', async () => {
    const before = await snapshot(db, SUBMISSIONS);
    for (const submissionId of [sid().toUpperCase(), sid().slice(1), `${sid()}0`, 'g'.repeat(32), '', 42]) {
      const res = await submit(CLASS_CODE, { submissionId, sittingId: CONTRACTS_SITTING, text: 'Hi?' });
      expect(res.status, String(submissionId)).toBe(422);
      expect((await json<ErrorBody>(res)).error.code).toBe('VALIDATION');
    }
    expect(await snapshot(db, SUBMISSIONS)).toEqual(before);
  });

  it('US-074-AC4: a body over the SC-13 size returns 413 before JSON parsing (class 8 KB, event 64 KB)', async () => {
    const before = await snapshot(db, SUBMISSIONS);
    // Not JSON at all: a parse would answer 422, so 413 proves the size check ran first.
    for (const [code, size] of [[CLASS_CODE, 8 * 1024 + 1], [EVENT_CODE, 64 * 1024 + 1]] as const) {
      const res = await submitRaw(code, '{'.repeat(size));
      expect(res.status, code).toBe(413);
      expect((await json<ErrorBody>(res)).error.code).toBe('TOO_LARGE');
    }
    // A class body that would fit an event is still too large for a class.
    expect((await submitRaw(CLASS_CODE, 'x'.repeat(20 * 1024))).status).toBe(413);
    expect(await snapshot(db, SUBMISSIONS)).toEqual(before);
  });

  it('US-074-AC5: a body that is not JSON returns 422', async () => {
    const before = await snapshot(db, SUBMISSIONS);
    for (const raw of ['', 'text=hello', '{"submissionId": "', 'undefined']) {
      const res = await submitRaw(CLASS_CODE, raw);
      expect(res.status, raw).toBe(422);
      expect((await json<ErrorBody>(res)).error.code).toBe('VALIDATION');
    }
    expect(await snapshot(db, SUBMISSIONS)).toEqual(before);
  });

  it('US-092-AC6: the submission route refuses with 422 every body the shared submissionBody schema refuses', async () => {
    const bodies: unknown[] = [
      {},
      { submissionId: sid(), text: 'No sitting' },
      { submissionId: sid(), sittingId: CONTRACTS_SITTING },
      { submissionId: sid(), sittingId: CONTRACTS_SITTING, text: 'Hi', extra: 1 },
      { submissionId: sid(), sittingId: '', text: 'Hi' },
      { submissionId: sid(), sittingId: CONTRACTS_SITTING, text: 5 },
      { submissionId: sid(), sittingId: DINNER_SITTING, answers: [] },
      { submissionId: sid(), sittingId: DINNER_SITTING, answers: { [NAME]: null } },
      [],
      'just a string',
      null,
    ];
    const before = await snapshot(db, SUBMISSIONS);
    for (const body of bodies) {
      expect(submissionBody.safeParse(body).success, JSON.stringify(body)).toBe(false);
      const res = await submit(CLASS_CODE, body);
      expect(res.status, JSON.stringify(body)).toBe(422);
    }
    expect(await snapshot(db, SUBMISSIONS)).toEqual(before);
  });
});

describe('US-067 class rows', () => {
  it('US-067-AC2: row numbers are allocated in the insert batch: 2, then 3, no gaps or repeats under 20 concurrent submissions', { timeout: HEAVY_TIMEOUT_MS }, async () => {
    const started = await json<{ sitting: { id: string } }>(await api().post(`/api/items/${BUSINESS.id}/session/start`));
    const sittingId = started.sitting.id;
    const first = await submit(BUSINESS.code, { submissionId: sid(), sittingId, text: 'First?' });
    expect(first.status).toBe(201);
    const second = await submit(BUSINESS.code, { submissionId: sid(), sittingId, text: 'Second?' });
    expect(second.status).toBe(201);
    const rows = async () =>
      (await db.prepare('SELECT row_number FROM submissions WHERE sitting_id = ? ORDER BY row_number').bind(sittingId).all<{ row_number: number }>()).results.map((r) => r.row_number);
    expect(await rows()).toEqual([2, 3]);

    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => submit(BUSINESS.code, { submissionId: sid(), sittingId, text: `Concurrent ${i}?` }, { deviceId: `${i}`.padStart(32, 'c') })),
    );
    expect(results.map((r) => r.status)).toEqual(Array(20).fill(201));
    expect(await rows()).toEqual(Array.from({ length: 22 }, (_, i) => i + 2));
    expect(await sittingRow(sittingId)).toEqual({ next_row: 24, submission_count: 22 });
  });

  it('US-067-AC2: with a fault injected after the insert statement, no row exists and next_row is unchanged', async () => {
    const before = [await snapshot(db, SUBMISSIONS), await snapshot(db, SITTINGS)];
    const res = await submit(CLASS_CODE, { submissionId: sid(), sittingId: CONTRACTS_SITTING, text: 'Faulty?' }, { hooks: { batchFault: (i) => i === 1 } });
    expect(res.status).toBe(500);
    expect([await snapshot(db, SUBMISSIONS), await snapshot(db, SITTINGS)]).toEqual(before);
  });

  it('US-067-AC4: a repeated submissionId returns 200, allocates no row and changes neither next_row nor submission_count; the next new one gets the next row', async () => {
    const id = sid();
    const body = { submissionId: id, sittingId: CONTRACTS_SITTING, text: 'Asked twice?' };
    expect((await submit(CLASS_CODE, body)).status).toBe(201);
    const before = [await snapshot(db, SUBMISSIONS), await sittingRow(CONTRACTS_SITTING)];
    expect(before[1]).toEqual({ next_row: 17, submission_count: 15 });

    const again = await submit(CLASS_CODE, body);
    expect(again.status).toBe(200);
    expect(await json(again)).toEqual({ status: 'received' });
    // Same id with different text, and concurrent repeats: still nothing new.
    const repeats = await Promise.all(Array.from({ length: 5 }, () => submit(CLASS_CODE, { ...body, text: 'Changed?' })));
    expect(repeats.map((r) => r.status)).toEqual(Array(5).fill(200));
    expect([await snapshot(db, SUBMISSIONS), await sittingRow(CONTRACTS_SITTING)]).toEqual(before);

    expect((await submit(CLASS_CODE, { submissionId: sid(), sittingId: CONTRACTS_SITTING, text: 'New one?' })).status).toBe(201);
    const last = await db.prepare('SELECT row_number FROM submissions ORDER BY seq DESC').first<{ row_number: number }>();
    expect(last!.row_number).toBe(17);
    expect(await sittingRow(CONTRACTS_SITTING)).toEqual({ next_row: 18, submission_count: 16 });
  });

  it('US-067-AC4: concurrent first sends of one submissionId create exactly one row', async () => {
    const body = { submissionId: sid(), sittingId: CONTRACTS_SITTING, text: 'Double tap?' };
    const results = await Promise.all(Array.from({ length: 4 }, () => submit(CLASS_CODE, body)));
    expect(results.map((r) => r.status).sort()).toEqual([200, 200, 200, 201]);
    const count = await db.prepare('SELECT COUNT(*) AS n FROM submissions WHERE submission_id = ?').bind(body.submissionId).first<{ n: number }>();
    expect(count!.n).toBe(1);
    expect(await sittingRow(CONTRACTS_SITTING)).toEqual({ next_row: 17, submission_count: 15 });
  });

  it('a submission to a stopped event returns 409 SESSION_CLOSED', async () => {
    expect(OPEN_HOUSE.status).toBe('not_open');
    const res = await submit('QW5E8N', { submissionId: sid(), sittingId: 'st_qw5e8n00000000000001', answers: VALID_ANSWERS });
    expect(res.status).toBe(409);
  });
});
