// Area F form API: PUT /api/items/:id/form (US-040-AC3, US-043-AC6, US-045-AC3/AC7, US-046-AC1, US-047-AC3, US-092-AC6).
import { env } from 'cloudflare:test';
import { formPutBody } from '@askfeedback/shared';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { KEY_NORMALISED, TEST_NOW, eventQuestions, homeItems } from '../../../fixtures/index.ts';
import { homeFixture, workspaceFixture } from '../../../fixtures/seed.ts';
import { ensureTabHeader } from '../src/jobs.ts';
import { fixedClock, host, json, rawFetch, resetTables, seedAsOwner, snapshot } from './helpers.ts';
import type { CallOptions } from './helpers.ts';

const db = env.DB;
const ITEM_TABLES = ['sheet_jobs', 'submissions', 'sittings', 'form_questions', 'items'];
const FORM_ITEMS = 'SELECT id, form_title, form_description, form_version FROM items ORDER BY id';
const QUESTIONS = 'SELECT * FROM form_questions ORDER BY item_id, position';

const api = (opts: CallOptions = {}) => host(KEY_NORMALISED, opts);
const byName = (name: string) => homeItems.find((i) => i.name === name)!;
const OPEN_HOUSE = byName('Open House 2026'); // stopped event, 5 questions, version 1
const DINNER = byName('Annual Community Dinner'); // open event
const CONTRACTS = byName('Contracts 101, Tuesday evening'); // class

type ErrorBody = { error: { code: string; message: string; detail?: unknown } };
interface Q {
  id?: string;
  text: string;
  type: string;
  required: boolean;
  options: string[];
}
interface Form {
  title: string;
  description: string;
  version: number;
  questions: Required<Q>[];
}

const q = (over: Partial<Q> = {}): Q => ({ text: 'New question?', type: 'short', required: false, options: [], ...over });
const put = (id: string, body: unknown, opts?: CallOptions) => api(opts).put(`/api/items/${id}/form`, body);
const getForm = async (id: string) => (await json<{ form: Form }>(await api().get(`/api/items/${id}`))).form;
const KV = 'SELECT * FROM kv ORDER BY key';
/** Every table the form replace batch writes: items, form_questions and the kv claim row. */
const both = async () => [await snapshot(db, FORM_ITEMS), await snapshot(db, QUESTIONS), await snapshot(db, KV)];

beforeAll(async () => {
  await resetTables(db, ['workspace', 'rate_counters']);
  await seedAsOwner(db, workspaceFixture());
});

beforeEach(async () => {
  await resetTables(db, ITEM_TABLES);
  await seedAsOwner(db, homeFixture());
});

describe('US-045 autosave versions', () => {
  it('US-045-AC3: PUT with the current version returns 200 and version + 1 and replaces the form', async () => {
    const current = await getForm(OPEN_HOUSE.id);
    expect(current.version).toBe(1);
    const res = await put(OPEN_HOUSE.id, {
      title: 'Open House feedback',
      description: 'Two minutes, promise.',
      version: 1,
      questions: [{ ...current.questions[1]! }, q({ text: 'Would you come back?', type: 'multiple_choice', required: true, options: ['Yes', 'No'] })],
    });
    expect(res.status).toBe(200);
    expect(await json(res)).toEqual({ version: 2 });
    const after = await getForm(OPEN_HOUSE.id);
    expect(after).toMatchObject({ title: 'Open House feedback', description: 'Two minutes, promise.', version: 2 });
    expect(after.questions.map((x) => [x.text, x.type, x.required, x.options])).toEqual([
      [current.questions[1]!.text, 'multiple_choice', true, current.questions[1]!.options],
      ['Would you come back?', 'multiple_choice', true, ['Yes', 'No']],
    ]);
    // The kept question keeps its id; the new one gets an fq_ id.
    expect(after.questions[0]!.id).toBe(current.questions[1]!.id);
    expect(after.questions[1]!.id).toMatch(/^fq_[0-9a-z]{20}$/);
    // The next save goes from the new version.
    expect((await put(OPEN_HOUSE.id, { title: 'T', description: '', version: 2, questions: [] })).status).toBe(200);
  });

  it('US-045-AC3: PUT with an older version returns 409 FORM_STALE with the current form in detail and changes nothing', async () => {
    expect((await put(OPEN_HOUSE.id, { title: 'First', description: '', version: 1, questions: [q()] })).status).toBe(200);
    const before = await both();
    const current = await getForm(OPEN_HOUSE.id);
    const res = await put(OPEN_HOUSE.id, { title: 'Second', description: '', version: 1, questions: [] });
    expect(res.status).toBe(409);
    const body = await json<ErrorBody>(res);
    expect(body.error.code).toBe('FORM_STALE');
    expect(body.error.detail).toEqual(current);
    expect(await both()).toEqual(before);
  });

  it('US-045-AC7: with a fault injected after the items update of the replace batch, the previous form is intact', async () => {
    const before = await both();
    // Statement 0 claims the kv token, statement 1 updates items; the fault lands before the question delete.
    const res = await put(OPEN_HOUSE.id, { title: 'Broken', description: '', version: 1, questions: [q(), q()] }, { hooks: { batchFault: (i) => i === 2 } });
    expect(res.status).toBe(500);
    expect(await both()).toEqual(before);
    expect((await getForm(OPEN_HOUSE.id)).questions).toHaveLength(5);
  });

  it('US-045-AC7: a completed replace leaves no form.put claim row behind in kv', async () => {
    expect((await put(OPEN_HOUSE.id, { title: 'One', description: '', version: 1, questions: [q()] })).status).toBe(200);
    expect((await put(OPEN_HOUSE.id, { title: 'Two', description: '', version: 2, questions: [q(), q()] })).status).toBe(200);
    // A refused save (stale version) leaves none either.
    expect((await put(OPEN_HOUSE.id, { title: 'Stale', description: '', version: 1, questions: [] })).status).toBe(409);
    expect(await snapshot(db, "SELECT key FROM kv WHERE key LIKE 'form.put:%'")).toEqual([]);
  });

  it('question ids from another item are not reused; repeated ids get fresh ones', async () => {
    const dinnerFirst = eventQuestions[0]!.id; // belongs to RT8W3H
    const own = (await getForm(OPEN_HOUSE.id)).questions[0]!.id;
    const res = await put(OPEN_HOUSE.id, { title: 'T', description: '', version: 1, questions: [q({ id: dinnerFirst }), q({ id: own }), q({ id: own })] });
    expect(res.status).toBe(200);
    const ids = (await getForm(OPEN_HOUSE.id)).questions.map((x) => x.id);
    expect(ids[0]).not.toBe(dinnerFirst);
    expect(ids[1]).toBe(own);
    expect(new Set(ids).size).toBe(3);
    expect((await getForm(DINNER.id)).questions.map((x) => x.id)).toEqual(eventQuestions.map((x) => x.id));
  });
});

describe('US-046 questions locked while open', () => {
  it('US-046-AC1: PUT while a sitting is open returns 409 SESSION_OPEN and changes nothing', async () => {
    const before = await both();
    const res = await put(DINNER.id, { title: 'Changed', description: '', version: 1, questions: [] });
    expect(res.status).toBe(409);
    expect((await json<ErrorBody>(res)).error.code).toBe('SESSION_OPEN');
    expect(await both()).toEqual(before);
  });
});

describe('US-040 and US-043 limits', () => {
  it('US-040-AC3: PUT rejects a title over 120 or a description over 500 with 422 and leaves the form unchanged', async () => {
    const before = await both();
    for (const body of [
      { title: 't'.repeat(121), description: '', version: 1, questions: [] },
      { title: 'T', description: 'd'.repeat(501), version: 1, questions: [] },
    ]) {
      const res = await put(OPEN_HOUSE.id, body);
      expect(res.status).toBe(422);
      expect((await json<ErrorBody>(res)).error.code).toBe('VALIDATION');
    }
    expect(await both()).toEqual(before);
    expect((await put(OPEN_HOUSE.id, { title: '😀'.repeat(120), description: 'd'.repeat(500), version: 1, questions: [] })).status).toBe(200);
  });

  it('US-043-AC6: PUT accepts drafts (empty texts, choice questions without options) and stores them as sent', async () => {
    const draft = [
      q({ text: '' }),
      q({ text: 'Pick one', type: 'multiple_choice', options: [] }),
      q({ text: 'Pick any', type: 'checkboxes', options: ['', 'Dinner', 'dinner'] }),
    ];
    const res = await put(OPEN_HOUSE.id, { title: 'Draft', description: '', version: 1, questions: draft });
    expect(res.status).toBe(200);
    const stored = (await getForm(OPEN_HOUSE.id)).questions.map((x) => ({ text: x.text, type: x.type, required: x.required, options: x.options }));
    expect(stored).toEqual(draft);
  });

  it('US-043-AC6: PUT rejects more than 30 questions, more than 20 options, question text over 300 or option text over 100 with 422 and changes nothing', async () => {
    const before = await both();
    const cases = [
      Array.from({ length: 31 }, () => q()),
      [q({ type: 'checkboxes', options: Array.from({ length: 21 }, (_, i) => `Option ${i + 1}`) })],
      [q({ text: 'x'.repeat(301) })],
      [q({ type: 'multiple_choice', options: ['o'.repeat(101)] })],
    ];
    for (const questions of cases) {
      const res = await put(OPEN_HOUSE.id, { title: 'T', description: '', version: 1, questions });
      expect(res.status).toBe(422);
    }
    expect(await both()).toEqual(before);
    // The limits themselves are accepted.
    const edge = [...Array.from({ length: 29 }, () => q({ text: 'x'.repeat(300) })), q({ type: 'checkboxes', options: Array.from({ length: 20 }, (_, i) => 'o'.repeat(98) + String(i).padStart(2, '0')) })];
    expect((await put(OPEN_HOUSE.id, { title: 'T', description: '', version: 1, questions: edge })).status).toBe(200);
  });

  it('PUT on a class, an unknown or a deleted item returns 404', async () => {
    const body = { title: 'T', description: '', version: 1, questions: [] };
    expect((await put(CONTRACTS.id, body)).status).toBe(404);
    expect((await put('it_doesnotexist0000000', body)).status).toBe(404);
    expect((await api().del(`/api/items/${OPEN_HOUSE.id}`)).status).toBe(204);
    expect((await put(OPEN_HOUSE.id, body)).status).toBe(404);
  });
});

describe('US-047-AC3 snapshots are frozen', () => {
  it('US-047-AC3: editing questions after a sitting does not change that sitting snapshot or tab header', async () => {
    const started = await json<{ sitting: { id: string } }>(await api().post(`/api/items/${OPEN_HOUSE.id}/session/start`));
    await api({ clock: fixedClock(TEST_NOW + 3_600_000) }).post(`/api/items/${OPEN_HOUSE.id}/session/stop`);
    const sittingSql = `SELECT * FROM sittings WHERE id = '${started.sitting.id}'`;
    const job = await db.prepare(`SELECT id FROM sheet_jobs WHERE sitting_id = ? AND kind = 'ensure_tab'`).bind(started.sitting.id).first<{ id: string }>();
    const beforeSitting = await snapshot(db, sittingSql);
    const beforeHeader = await ensureTabHeader(db, job!.id);
    expect(beforeHeader).toEqual(['Date', 'Time', 'Event name', ...eventQuestions.map((x) => x.text)]);

    const res = await put(OPEN_HOUSE.id, { title: 'Next year', description: '', version: 1, questions: [q({ text: 'Totally different?' })] });
    expect(res.status).toBe(200);
    expect(await snapshot(db, sittingSql)).toEqual(beforeSitting);
    expect(await ensureTabHeader(db, job!.id)).toEqual(beforeHeader);
  });
});

describe('US-092-AC6 the form route parses bodies with the shared schema', () => {
  it('US-092-AC6: PUT /api/items/:id/form refuses with 422 every body the shared formPutBody schema refuses', async () => {
    const bodies: unknown[] = [
      {},
      { title: 'T', description: '', questions: [] },
      { title: 'T', description: '', questions: [], version: 1, extra: true },
      { title: 'T', description: '', questions: [q({ type: 'dropdown' })], version: 1 },
      { title: 'T', description: '', questions: [q({ options: ['A'] })], version: 1 },
      { title: 'T', description: '', questions: [{ text: 'Q' }], version: 1 },
      { title: '', description: '', questions: [], version: 1 },
      { title: 'T', description: '', questions: [], version: -1 },
      { title: 'T', description: '', questions: [], version: '1' },
      [],
      null,
    ];
    const before = await both();
    for (const body of bodies) {
      expect(formPutBody.safeParse(body).success, JSON.stringify(body)).toBe(false);
      const res = await put(OPEN_HOUSE.id, body);
      expect(res.status, JSON.stringify(body)).toBe(422);
      expect((await json<ErrorBody>(res)).error.code).toBe('VALIDATION');
    }
    const notJson = await rawFetch('PUT', `/api/items/${OPEN_HOUSE.id}/form`, {
      rawBody: '{"title": ',
      headers: { Authorization: `Bearer ${KEY_NORMALISED}`, 'Content-Type': 'application/json' },
    });
    expect(notJson.status).toBe(422);
    expect(await both()).toEqual(before);
  });
});
