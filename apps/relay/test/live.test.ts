// GET /api/items/:id/live (SC-9) and POST /api/items/:id/questions/:qid/hide.
// US-027-AC1, US-028-AC1, US-030-AC3/AC5, US-048-AC1, US-049-AC2.
import { env } from 'cloudflare:test';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { EVENT_CODE, KEY_NORMALISED, TEST_NOW, eventQuestions, homeItems } from '../../../fixtures/index.ts';
import { homeFixture, workspaceFixture } from '../../../fixtures/seed.ts';
import type { SeedFixture } from '../../../fixtures/seed.ts';
import { fixedClock, host, json, phone, resetTables, seedAsOwner, snapshot } from './helpers.ts';

const db = env.DB;
const ITEM_TABLES = ['sheet_jobs', 'submissions', 'sittings', 'form_questions', 'items', 'rate_counters'];
const SUBMISSIONS = 'SELECT * FROM submissions ORDER BY seq';

const byName = (name: string) => homeItems.find((i) => i.name === name)!;
const CONTRACTS = byName('Contracts 101, Tuesday evening'); // open class
const BUSINESS = byName('Business Law, Thursday'); // stopped class
const ECONOMICS = byName('Introduction to Economics'); // never run
const DINNER = byName('Annual Community Dinner'); // open event, sitting count 19
const OPEN_HOUSE = byName('Open House 2026'); // stopped event, 112 responses in its one sitting
const OPEN = 'st_mn4k7q00000000000006';
const PREVIOUS = 'st_mn4k7q00000000000005';
const BUSINESS_LAST = 'st_hb3x9p00000000000004';
const DINNER_SITTING = 'st_rt8w3h00000000000002';

const id = (k: number) => k.toString(16).padStart(32, 'b');
const LIVE_KEYS = ['count', 'cursor', 'google', 'hiddenIds', 'lastAt', 'open', 'pendingWrites', 'questions', 'sitting'];

interface Live {
  open: boolean;
  sitting: { id: string; startedAt: number; stoppedAt: number | null; stopReason: string | null; tabTitle: string } | null;
  count: number;
  lastAt: number | null;
  questions: { id: string; seq: number; text: string; receivedAt: number }[];
  hiddenIds: string[];
  cursor: number;
  pendingWrites: number;
  google: { state: string; lastError: string | null; lastSuccessAt: number | null };
}

/** seq 1-2 previous sitting; 3-6 open sitting (4 hidden); 7 another item; 8 a pending job is separate. */
function sub(seq: number, sittingId: string, itemId: string, text: string, hidden = 0, status = 'pending') {
  return {
    sql: `INSERT INTO submissions (seq, submission_id, sitting_id, item_id, received_at, row_number, payload_json, hidden, sheet_status)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    params: [seq, id(seq), sittingId, itemId, TEST_NOW + seq * 60_000, 100 + seq, JSON.stringify({ text }), hidden, status],
  };
}
const questions: SeedFixture = {
  name: 'live-questions',
  statements: [
    sub(1, PREVIOUS, CONTRACTS.id, 'Old one?', 0, 'written'),
    sub(2, PREVIOUS, CONTRACTS.id, 'Old two?', 0, 'written'),
    sub(3, OPEN, CONTRACTS.id, 'First?'),
    sub(4, OPEN, CONTRACTS.id, 'Rude hidden one', 1),
    sub(5, OPEN, CONTRACTS.id, 'Third?', 0, 'written'),
    sub(6, OPEN, CONTRACTS.id, 'Fourth?'),
    sub(7, BUSINESS_LAST, BUSINESS.id, 'Business?'),
    {
      sql: `INSERT INTO sheet_jobs (id, item_id, sitting_id, kind, status, attempts, created_at) VALUES ('jb_livependingjob00001', ?, ?, 'ensure_tab', 'pending', 0, ?)`,
      params: [CONTRACTS.id, OPEN, TEST_NOW],
    },
  ],
};

const api = () => host(KEY_NORMALISED);
const live = async (itemId: string, after?: string | number) => {
  const res = await api().get(`/api/items/${itemId}/live${after === undefined ? '' : `?after=${after}`}`);
  expect(res.status).toBe(200);
  return json<Live>(res);
};
const hide = (itemId: string, qid: string) => api().post(`/api/items/${itemId}/questions/${qid}/hide`);

beforeAll(async () => {
  await resetTables(db, ['workspace']);
  await seedAsOwner(db, workspaceFixture());
});

beforeEach(async () => {
  await resetTables(db, ITEM_TABLES);
  await seedAsOwner(db, homeFixture());
  await seedAsOwner(db, questions);
});

describe('US-027 class live feed', () => {
  it('US-027-AC1: returns the open sitting non-hidden questions with seq > after, ascending, cursor = highest seq returned', async () => {
    const body = await live(CONTRACTS.id, 0);
    expect(Object.keys(body).sort()).toEqual(LIVE_KEYS);
    expect(body.open).toBe(true);
    expect(body.sitting).toEqual({ id: OPEN, startedAt: CONTRACTS.lastRunAt, stoppedAt: null, stopReason: null, tabTitle: '25 Nov 2026' });
    expect(body.questions).toEqual([
      { id: id(3), seq: 3, text: 'First?', receivedAt: TEST_NOW + 3 * 60_000 },
      { id: id(5), seq: 5, text: 'Third?', receivedAt: TEST_NOW + 5 * 60_000 },
      { id: id(6), seq: 6, text: 'Fourth?', receivedAt: TEST_NOW + 6 * 60_000 },
    ]);
    expect(body.cursor).toBe(6);
    expect((await live(CONTRACTS.id)).questions.map((q) => q.seq)).toEqual([3, 5, 6]);
  });

  it('US-027-AC1: after filters by seq; with nothing newer the cursor equals after', async () => {
    const mid = await live(CONTRACTS.id, 3);
    expect(mid.questions.map((q) => q.seq)).toEqual([5, 6]);
    expect(mid.cursor).toBe(6);
    const none = await live(CONTRACTS.id, 6);
    expect(none.questions).toEqual([]);
    expect(none.cursor).toBe(6);
    expect((await live(CONTRACTS.id, 99)).cursor).toBe(99);
  });

  it('US-027-AC1: with no open sitting, the most recent sitting is returned; never run gives sitting null', async () => {
    const stopped = await live(BUSINESS.id, 0);
    expect(stopped.open).toBe(false);
    expect(stopped.sitting!.id).toBe(BUSINESS_LAST);
    expect(stopped.questions.map((q) => q.text)).toEqual(['Business?']);
    const never = await live(ECONOMICS.id, 0);
    expect(never).toMatchObject({ open: false, sitting: null, count: 0, lastAt: null, questions: [], hiddenIds: [], cursor: 0 });
  });

  it('US-027-AC1: a malformed after is 422; an unknown or deleted item is 404', async () => {
    for (const after of ['abc', '-1', '1.5', '']) {
      expect((await api().get(`/api/items/${CONTRACTS.id}/live?after=${after}`)).status, after).toBe(422);
    }
    expect((await api().get('/api/items/it_doesnotexist0000000/live')).status).toBe(404);
    await api().del(`/api/items/${ECONOMICS.id}`);
    expect((await api().get(`/api/items/${ECONOMICS.id}/live`)).status).toBe(404);
  });

  it('US-028-AC1: live.count equals the number of non-hidden submissions in the sitting, whatever after is', async () => {
    expect((await live(CONTRACTS.id, 0)).count).toBe(3);
    expect((await live(CONTRACTS.id, 6)).count).toBe(3);
    expect((await live(BUSINESS.id)).count).toBe(1);
  });

  it('pendingWrites counts the item pending submissions and jobs; google is reported; lastAt is the latest receipt', async () => {
    const body = await live(CONTRACTS.id);
    expect(body.pendingWrites).toBe(4); // seq 3, 4, 6 and the pending job
    expect(body.google).toEqual({ state: 'fake', lastError: null, lastSuccessAt: null });
    expect(body.lastAt).toBe(TEST_NOW + 6 * 60_000);
  });
});

describe('US-030 hide a bubble', () => {
  it('US-030-AC3: hide sets hidden; live lists the id in hiddenIds and drops it from questions and count', async () => {
    const res = await hide(CONTRACTS.id, id(5));
    expect(res.status).toBe(200);
    const row = await db.prepare('SELECT hidden, sheet_status FROM submissions WHERE seq = 5').first<{ hidden: number; sheet_status: string }>();
    expect(row).toEqual({ hidden: 1, sheet_status: 'written' });
    const body = await live(CONTRACTS.id, 0);
    expect(body.hiddenIds.sort()).toEqual([id(4), id(5)].sort());
    expect(body.questions.map((q) => q.seq)).toEqual([3, 6]);
    expect(body.count).toBe(2);
    // Another laptop polling from its cursor still learns about the hide.
    expect((await live(CONTRACTS.id, 6)).hiddenIds).toContain(id(5));
    // Hiding again is harmless.
    expect((await hide(CONTRACTS.id, id(5))).status).toBe(200);
  });

  it('US-030-AC5: hiding an unknown id, one belonging to another item, or an event response returns 404 and changes nothing', async () => {
    const before = await snapshot(db, SUBMISSIONS);
    expect((await hide(CONTRACTS.id, id(999))).status).toBe(404);
    expect((await hide(CONTRACTS.id, id(7))).status).toBe(404); // Business Law's question
    expect((await hide(BUSINESS.id, id(3))).status).toBe(404); // Contracts' question through Business Law
    expect((await hide('it_doesnotexist0000000', id(3))).status).toBe(404);
    expect(await snapshot(db, SUBMISSIONS)).toEqual(before);
  });
});

describe('US-048 and US-049 event live', () => {
  const answers = { [eventQuestions[0]!.id]: 'SECRET-ENJOY-TEXT', [eventQuestions[1]!.id]: 'Social media', [eventQuestions[2]!.id]: ['Silent auction'], [eventQuestions[4]!.id]: 'SECRET-NAME' };
  async function respond(k: number) {
    const res = await phone(EVENT_CODE, { deviceId: id(500 + k), clock: fixedClock(TEST_NOW + k * 1000) }).post(`/api/public/items/${EVENT_CODE}/submissions`, {
      submissionId: id(600 + k),
      sittingId: DINNER_SITTING,
      answers,
    });
    expect(res.status).toBe(201);
  }

  it('US-048-AC1: live.count for an event is the number of submissions in the open or most recent sitting', async () => {
    expect((await live(DINNER.id)).count).toBe(19); // the seeded sitting count, rows already purged
    await respond(1);
    await respond(2);
    const body = await live(DINNER.id);
    expect(body.count).toBe(21);
    expect(body.lastAt).toBe(TEST_NOW + 2000);
    const stopped = await live(OPEN_HOUSE.id);
    expect(stopped).toMatchObject({ open: false, count: 112 });
  });

  it('US-049-AC2: the event live response contains no answer content in any field', async () => {
    await respond(1);
    const res = await api().get(`/api/items/${DINNER.id}/live?after=0`);
    const text = await res.text();
    const body = JSON.parse(text) as Live;
    expect(Object.keys(body).sort()).toEqual(LIVE_KEYS);
    expect(body.questions).toEqual([]);
    expect(body.hiddenIds).toEqual([]);
    for (const secret of ['SECRET-ENJOY-TEXT', 'SECRET-NAME', 'Social media', 'Silent auction', 'answers']) expect(text).not.toContain(secret);
    // Event responses cannot be hidden through the class route either.
    expect((await hide(DINNER.id, id(601))).status).toBe(404);
  });
});
