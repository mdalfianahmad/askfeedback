// The flush engine's jobs and row content: US-065, US-066-AC1..3, US-072, US-067-AC1/AC3,
// US-068, US-025-AC4, US-030-AC4, US-017-AC4.
import { beforeEach, describe, expect, it } from 'vitest';
import { KEY_NORMALISED, eventQuestions } from '../../../fixtures/index.ts';
import { host, json } from './helpers.ts';
import {
  CLASS_HEADER,
  CLASS_NAME,
  EVENT_HEADER,
  EVENT_NAME,
  MINUTE,
  ask,
  context,
  createItem,
  db,
  fakeGoogle,
  fakeTab,
  flush,
  freshRelay,
  hostOf,
  itemRow,
  jobsOf,
  putEventForm,
  setFault,
  sittingRow,
  start,
  stop,
  submit,
  subsOf,
} from './sheets-helpers.ts';
import type { Ctx } from './sheets-helpers.ts';

let ctx: Ctx;

beforeEach(async () => {
  await freshRelay();
  ctx = context();
});

describe('US-065 one spreadsheet per item', () => {
  it('US-065-AC1: create_spreadsheet calls ensureFolder(DRIVE_FOLDER_NAME), caches the folder id in kv, calls createSpreadsheet(<item name>, folderId) and stores id and URL on the item', async () => {
    const item = await createItem(ctx, 'class', CLASS_NAME);
    await flush(ctx, item.id);
    expect(ctx.rec.calls.map((c) => [c.method, c.args])).toEqual([
      ['ensureFolder', ['Ask & Feedback']],
      ['createSpreadsheet', [CLASS_NAME, expect.stringMatching(/^fakefolder_/)]],
    ]);
    const folderId = ctx.rec.calls[1]!.args[1] as string;
    expect(await db.prepare("SELECT value FROM kv WHERE key = 'drive.folder_id'").first('value')).toBe(folderId);
    const sheet = (await fakeGoogle()).spreadsheets[0]!;
    expect(sheet).toMatchObject({ title: CLASS_NAME, folderId });
    expect(await itemRow(item.id)).toMatchObject({ spreadsheet_id: sheet.id, spreadsheet_url: sheet.url, spreadsheet_state: 'ready' });
    expect(await jobsOf(item.id)).toEqual([expect.objectContaining({ kind: 'create_spreadsheet', status: 'done' })]);
    const api = await json<{ spreadsheetUrl: string; spreadsheetState: string }>(await hostOf(ctx).get(`/api/items/${item.id}`));
    expect(api).toMatchObject({ spreadsheetUrl: sheet.url, spreadsheetState: 'ready' });
  });

  it('US-065-AC1: DRIVE_FOLDER_NAME is read from the environment', async () => {
    const item = await createItem(ctx, 'class', CLASS_NAME);
    const { flushItem } = await import('../src/sheets/flush.ts');
    const { buildEnv } = await import('./helpers.ts');
    await flushItem(buildEnv({ clock: ctx.clock, hooks: ctx.hooks, vars: { DRIVE_FOLDER_NAME: 'Class logs' } }) as never, item.id);
    expect(ctx.rec.calls[0]).toMatchObject({ method: 'ensureFolder', args: ['Class logs'] });
  });

  it('US-065-AC2: a second item reuses the cached folder id (no second ensureFolder)', async () => {
    const a = await createItem(ctx, 'class', CLASS_NAME);
    const b = await createItem(ctx, 'event', EVENT_NAME);
    await flush(ctx, a.id);
    await flush(ctx, b.id);
    expect(ctx.rec.count('ensureFolder')).toBe(1);
    const creates = ctx.rec.calls.filter((c) => c.method === 'createSpreadsheet');
    expect(creates.map((c) => c.args)).toEqual([
      [CLASS_NAME, creates[0]!.args[1]],
      [EVENT_NAME, creates[0]!.args[1]],
    ]);
    expect((await fakeGoogle()).folders).toHaveLength(1);
  });

  it('US-065-AC3: while creation keeps failing, sessions start and submissions are accepted and queued', async () => {
    await setFault({ kind: 'transient', untilMs: ctx.clock.now() + 60 * MINUTE, methods: ['createSpreadsheet'] });
    const item = await createItem(ctx, 'class', CLASS_NAME);
    await flush(ctx, item.id);
    const sid = await start(ctx, item.id);
    ctx.clock.advance(MINUTE);
    const res = await submit(ctx, item.code, { sittingId: sid, text: 'Is silence acceptance?' });
    expect(res.status).toBe(201);
    await flush(ctx, item.id);
    expect(await subsOf(item.id)).toEqual([expect.objectContaining({ row_number: 2, sheet_status: 'pending' })]);
    expect(await itemRow(item.id)).toMatchObject({ spreadsheet_id: null, spreadsheet_state: 'pending' });
    expect(await jobsOf(item.id)).toEqual([
      expect.objectContaining({ kind: 'create_spreadsheet', status: 'pending', attempts: 1 }),
      expect.objectContaining({ kind: 'ensure_tab', status: 'pending', attempts: 0 }),
    ]);
    expect(ctx.rec.count('ensureTab')).toBe(0);
    expect(ctx.rec.count('writeRows')).toBe(0);
  });

  it('US-065-AC4: an item that already has a spreadsheet id finishes the job without calling createSpreadsheet', async () => {
    const item = await createItem(ctx, 'class', CLASS_NAME);
    await flush(ctx, item.id);
    // A second create job (for example re-queued) must not make a second spreadsheet.
    await db
      .prepare("INSERT INTO sheet_jobs (id, item_id, sitting_id, kind, status, attempts, next_attempt_at, created_at) VALUES ('jb_second_create_job_01', ?, NULL, 'create_spreadsheet', 'pending', 0, ?, ?)")
      .bind(item.id, ctx.clock.now(), ctx.clock.now())
      .run();
    ctx.rec.calls.length = 0;
    await flush(ctx, item.id);
    expect(ctx.rec.calls).toEqual([]);
    expect(await jobsOf(item.id)).toEqual([expect.objectContaining({ status: 'done' }), expect.objectContaining({ status: 'done' })]);
    expect((await fakeGoogle()).spreadsheets).toHaveLength(1);
  });
});

describe('US-066 new tab with header at Start', () => {
  it('US-066-AC1: ensure_tab calls ensureTab(spreadsheetId, tab_title, header) and stores the sheetId and actual title', async () => {
    const item = await createItem(ctx, 'class', CLASS_NAME);
    const sid = await start(ctx, item.id);
    await flush(ctx, item.id);
    const sheetId = (await itemRow(item.id))!.spreadsheet_id;
    expect(ctx.rec.calls.find((c) => c.method === 'ensureTab')!.args).toEqual([sheetId, '1 Dec 2026', CLASS_HEADER]);
    const tab = await fakeTab(sheetId!, '1 Dec 2026');
    expect(await sittingRow(sid)).toMatchObject({ sheet_id: tab!.sheetId, tab_title: '1 Dec 2026' });
    expect(tab!.rows['1']).toEqual(CLASS_HEADER);
  });

  it('US-066-AC1: the event header is the sitting snapshot, and the stored title is the one Google gave', async () => {
    const item = await createItem(ctx, 'event', EVENT_NAME);
    await putEventForm(ctx, item.id);
    await flush(ctx, item.id);
    const ssId = (await itemRow(item.id))!.spreadsheet_id!;
    // Someone made a "1 Dec 2026" tab by hand.
    const { FakeSheetsDriver } = await import('../src/sheets/fake.ts');
    await new FakeSheetsDriver(db, ctx.clock, 'http://localhost:8787').ensureTab(ssId, '1 Dec 2026', ['by hand']);
    const sid = await start(ctx, item.id);
    await flush(ctx, item.id);
    expect(ctx.rec.calls.find((c) => c.method === 'ensureTab')!.args).toEqual([ssId, '1 Dec 2026', EVENT_HEADER]);
    expect(await sittingRow(sid)).toMatchObject({ tab_title: '1 Dec 2026 (2)' });
    expect((await fakeTab(ssId, '1 Dec 2026 (2)'))!.rows['1']).toEqual(EVENT_HEADER);
    const live = await json<{ sitting: { tabTitle: string } }>(await hostOf(ctx).get(`/api/items/${item.id}/live`));
    expect(live.sitting.tabTitle).toBe('1 Dec 2026 (2)');
  });

  it('US-066-AC2: ensure_tab waits (no call, no attempt) until the item spreadsheet exists', async () => {
    await setFault({ kind: 'rate', untilMs: ctx.clock.now() + 5 * MINUTE, methods: ['createSpreadsheet'] });
    const item = await createItem(ctx, 'class', CLASS_NAME);
    const sid = await start(ctx, item.id);
    await flush(ctx, item.id);
    expect(ctx.rec.count('ensureTab')).toBe(0);
    expect((await jobsOf(item.id))[1]).toMatchObject({ kind: 'ensure_tab', status: 'pending', attempts: 0, last_error: null });
    ctx.clock.advance(5 * MINUTE);
    await flush(ctx, item.id);
    expect(ctx.rec.calls.map((c) => c.method).filter((m) => m !== 'ensureFolder')).toEqual(['createSpreadsheet', 'createSpreadsheet', 'ensureTab']);
    expect((await sittingRow(sid))!.sheet_id).not.toBeNull();
  });

  it('US-066-AC3: re-running ensure_tab for a sitting that already has a sheetId creates no second tab', async () => {
    const item = await createItem(ctx, 'class', CLASS_NAME);
    const sid = await start(ctx, item.id);
    await flush(ctx, item.id);
    await db
      .prepare("INSERT INTO sheet_jobs (id, item_id, sitting_id, kind, status, attempts, next_attempt_at, created_at) VALUES ('jb_second_tab_job_00001', ?, ?, 'ensure_tab', 'pending', 0, ?, ?)")
      .bind(item.id, sid, ctx.clock.now(), ctx.clock.now())
      .run();
    await flush(ctx, item.id);
    expect(ctx.rec.count('ensureTab')).toBe(1);
    expect((await fakeGoogle()).spreadsheets[0]!.tabs.map((t) => t.title)).toEqual(['Sheet1', '1 Dec 2026']);
    expect((await jobsOf(item.id)).every((j) => j.status === 'done')).toBe(true);
  });
});

describe('US-072 rename follows to the spreadsheet', () => {
  it('US-072-AC1: rename_spreadsheet calls renameSpreadsheet(id, <current name>)', async () => {
    const item = await createItem(ctx, 'class', CLASS_NAME);
    await flush(ctx, item.id);
    await hostOf(ctx).patch(`/api/items/${item.id}`, { name: 'Contracts 101, Wednesday' });
    await hostOf(ctx).patch(`/api/items/${item.id}`, { name: 'Contracts 102' });
    await flush(ctx, item.id);
    const ssId = (await itemRow(item.id))!.spreadsheet_id;
    expect(ctx.rec.calls.filter((c) => c.method === 'renameSpreadsheet').map((c) => c.args)).toEqual([[ssId, 'Contracts 102']]);
    expect((await fakeGoogle()).spreadsheets[0]!.title).toBe('Contracts 102');
    expect((await jobsOf(item.id)).map((j) => j.status)).toEqual(['done', 'done', 'done']);
  });

  it('US-072-AC1: a rate or transient error on rename backs off as US-069-AC4', async () => {
    const item = await createItem(ctx, 'class', CLASS_NAME);
    await flush(ctx, item.id);
    await hostOf(ctx).patch(`/api/items/${item.id}`, { name: 'Contracts 102' });
    ctx.rec.fail('renameSpreadsheet', 'rate', 2);
    await flush(ctx, item.id);
    expect((await jobsOf(item.id))[1]).toMatchObject({ kind: 'rename_spreadsheet', status: 'pending', attempts: 1, next_attempt_at: ctx.clock.now() + 15_000 });
    ctx.clock.advance(15_000);
    await flush(ctx, item.id);
    expect((await jobsOf(item.id))[1]).toMatchObject({ attempts: 2, next_attempt_at: ctx.clock.now() + 30_000 });
    ctx.clock.advance(29_999);
    await flush(ctx, item.id);
    expect(ctx.rec.count('renameSpreadsheet')).toBe(2);
    ctx.clock.advance(1);
    await flush(ctx, item.id);
    expect((await jobsOf(item.id))[1]).toMatchObject({ status: 'done' });
    expect((await fakeGoogle()).spreadsheets[0]!.title).toBe('Contracts 102');
  });

  it('US-072-AC2: with no spreadsheet yet the rename job completes and creation later uses the current name', async () => {
    await setFault({ kind: 'transient', untilMs: ctx.clock.now() + MINUTE, methods: ['createSpreadsheet'] });
    const item = await createItem(ctx, 'class', CLASS_NAME);
    await flush(ctx, item.id);
    await hostOf(ctx).patch(`/api/items/${item.id}`, { name: 'Contracts 102' });
    ctx.clock.advance(MINUTE);
    await flush(ctx, item.id);
    expect(ctx.rec.count('renameSpreadsheet')).toBe(0);
    expect((await jobsOf(item.id)).map((j) => [j.kind, j.status])).toEqual([
      ['create_spreadsheet', 'done'],
      ['rename_spreadsheet', 'done'],
    ]);
    expect((await fakeGoogle()).spreadsheets.map((s) => s.title)).toEqual(['Contracts 102']);
  });
});

async function classSitting(): Promise<{ item: { id: string; code: string }; sid: string; ssId: string }> {
  const item = await createItem(ctx, 'class', CLASS_NAME);
  const sid = await start(ctx, item.id);
  await flush(ctx, item.id);
  return { item, sid, ssId: (await itemRow(item.id))!.spreadsheet_id! };
}

describe('US-067 class rows', () => {
  it('US-067-AC1: "Is silence acceptance?" received 2026-12-01T11:48:05Z becomes ["1 Dec 2026", "7:48:05 pm", "Contracts 101, Tuesday evening", "Is silence acceptance?"] at its row number', async () => {
    const { item, sid, ssId } = await classSitting();
    ctx.clock.set(Date.parse('2026-12-01T11:48:05Z'));
    await ask(ctx, item.code, sid, 'Is silence acceptance?');
    await flush(ctx, item.id);
    expect((await fakeTab(ssId, '1 Dec 2026'))!.rows).toEqual({
      '1': CLASS_HEADER,
      '2': ['1 Dec 2026', '7:48:05 pm', 'Contracts 101, Tuesday evening', 'Is silence acceptance?'],
    });
    expect(await subsOf(item.id)).toEqual([expect.objectContaining({ row_number: 2, sheet_status: 'written', written_at: ctx.clock.now() })]);
  });

  it('US-067-AC1: the name column is the name snapshotted at Start, even after a rename', async () => {
    const { item, sid, ssId } = await classSitting();
    await hostOf(ctx).patch(`/api/items/${item.id}`, { name: 'Renamed class' });
    await ask(ctx, item.code, sid, 'Q?');
    await flush(ctx, item.id);
    expect((await fakeTab(ssId, '1 Dec 2026'))!.rows['2']![2]).toBe(CLASS_NAME);
  });

  it('US-067-AC3: hidden questions are written like any other', async () => {
    const { item, sid, ssId } = await classSitting();
    const res = await ask(ctx, item.code, sid, 'Rude one');
    void res;
    const qid = (await db.prepare('SELECT submission_id FROM submissions WHERE item_id = ?').bind(item.id).first<{ submission_id: string }>())!.submission_id;
    expect((await host(KEY_NORMALISED, { clock: ctx.clock }).post(`/api/items/${item.id}/questions/${qid}/hide`)).status).toBe(200);
    await flush(ctx, item.id);
    expect((await fakeTab(ssId, '1 Dec 2026'))!.rows['2']![3]).toBe('Rude one');
  });
});

describe('US-030-AC4 and US-025-AC4', () => {
  it('US-030-AC4: a hidden submission is still written to the sheet, and marked written', async () => {
    const { item, sid, ssId } = await classSitting();
    await ask(ctx, item.code, sid, 'Visible?');
    await ask(ctx, item.code, sid, 'Spam spam');
    const hidden = (await db.prepare("SELECT submission_id FROM submissions WHERE item_id = ? AND row_number = 3").bind(item.id).first<{ submission_id: string }>())!;
    await hostOf(ctx).post(`/api/items/${item.id}/questions/${hidden.submission_id}/hide`);
    await flush(ctx, item.id);
    const rows = (await fakeTab(ssId, '1 Dec 2026'))!.rows;
    expect([rows['2']![3], rows['3']![3]]).toEqual(['Visible?', 'Spam spam']);
    expect((await subsOf(item.id)).map((s) => s.sheet_status)).toEqual(['written', 'written']);
  });

  it('US-025-AC4: rows received after SGT midnight in a sitting started before it go to the same tab with the new date', async () => {
    ctx.clock.set(Date.parse('2026-12-01T15:30:00Z')); // 11:30 pm SGT, 1 Dec
    const { item, sid, ssId } = await classSitting();
    ctx.clock.set(Date.parse('2026-12-01T15:59:59Z'));
    await ask(ctx, item.code, sid, 'Before midnight?');
    ctx.clock.set(Date.parse('2026-12-01T16:00:00Z')); // 12:00 am SGT, 2 Dec
    await ask(ctx, item.code, sid, 'After midnight?');
    await flush(ctx, item.id);
    const sheet = (await fakeGoogle()).spreadsheets.find((s) => s.id === ssId)!;
    expect(sheet.tabs.map((t) => t.title)).toEqual(['Sheet1', '1 Dec 2026']);
    expect(sheet.tabs[1]!.rows).toMatchObject({
      '2': ['1 Dec 2026', '11:59:59 pm', CLASS_NAME, 'Before midnight?'],
      '3': ['2 Dec 2026', '12:00:00 am', CLASS_NAME, 'After midnight?'],
    });
  });
});

async function eventSitting(): Promise<{ item: { id: string; code: string }; sid: string; ssId: string }> {
  const item = await createItem(ctx, 'event', EVENT_NAME);
  await putEventForm(ctx, item.id);
  const sid = await start(ctx, item.id);
  await flush(ctx, item.id);
  return { item, sid, ssId: (await itemRow(item.id))!.spreadsheet_id! };
}

const answerIds = async (itemId: string) =>
  (await db.prepare('SELECT id FROM form_questions WHERE item_id = ? ORDER BY position').bind(itemId).all<{ id: string }>()).results.map((r) => r.id);

describe('US-068 event rows', () => {
  it('US-068-AC1: answers in snapshot column order; checkboxes ["Silent auction","Dinner"] become "Dinner, Silent auction"', async () => {
    const { item, sid, ssId } = await eventSitting();
    const [q1, q2, q3, q4, q5] = await answerIds(item.id);
    ctx.clock.set(Date.parse('2026-12-01T12:05:00Z'));
    const res = await submit(ctx, item.code, {
      sittingId: sid,
      answers: { [q5!]: 'Aisha', [q3!]: ['Silent auction', 'Dinner'], [q2!]: 'Social media', [q1!]: 'The food', [q4!]: 'More seats' },
    });
    expect(res.status).toBe(201);
    await flush(ctx, item.id);
    expect((await fakeTab(ssId, '1 Dec 2026'))!.rows['2']).toEqual([
      '1 Dec 2026',
      '8:05:00 pm',
      EVENT_NAME,
      'The food',
      'Social media',
      'Dinner, Silent auction',
      'More seats',
      'Aisha',
    ]);
  });

  it('US-068-AC2: unanswered optional questions become ""', async () => {
    const { item, sid, ssId } = await eventSitting();
    const [, q2] = await answerIds(item.id);
    expect((await submit(ctx, item.code, { sittingId: sid, answers: { [q2!]: 'Other' } })).status).toBe(201);
    await flush(ctx, item.id);
    expect((await fakeTab(ssId, '1 Dec 2026'))!.rows['2']!.slice(3)).toEqual(['', 'Other', '', '', '']);
  });

  it('US-068-AC3: editing the form after Start does not change that sitting rows', async () => {
    const { item, sid, ssId } = await eventSitting();
    const ids = await answerIds(item.id);
    // Accepted while open, written only after the host stopped and edited the form.
    await setFault({ kind: 'transient', untilMs: ctx.clock.now() + MINUTE, methods: ['writeRows'] });
    const res = await submit(ctx, item.code, { sittingId: sid, answers: { [ids[0]!]: 'The food', [ids[1]!]: 'Social media', [ids[2]!]: ['Performance'] } });
    expect(res.status).toBe(201);
    await flush(ctx, item.id);
    await stop(ctx, item.id);
    const reordered = [...eventQuestions].reverse().map((q) => ({ ...q, text: `${q.text} (edited)` }));
    await putEventForm(ctx, item.id, reordered);
    ctx.clock.advance(MINUTE);
    await flush(ctx, item.id);
    const tab = (await fakeTab(ssId, '1 Dec 2026'))!;
    expect(tab.rows['1']).toEqual(EVENT_HEADER);
    expect(tab.rows['2']!.slice(3)).toEqual(['The food', 'Social media', 'Performance', '', '']);
  });
});

describe('US-017-AC4 deleted items', () => {
  it('US-017-AC4: queued sheet writes for a deleted item still flush', async () => {
    const { item, sid, ssId } = await classSitting();
    await ask(ctx, item.code, sid, 'Last question?');
    await stop(ctx, item.id);
    expect((await hostOf(ctx).del(`/api/items/${item.id}`)).status).toBe(204);
    await flush(ctx, item.id);
    expect((await fakeTab(ssId, '1 Dec 2026'))!.rows['2']![3]).toBe('Last question?');
    expect((await subsOf(item.id))[0]!.sheet_status).toBe('written');
  });
});
