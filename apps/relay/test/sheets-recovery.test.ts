// US-071 a tab or spreadsheet changed by hand.
import { beforeEach, describe, expect, it } from 'vitest';
import { json } from './helpers.ts';
import {
  CLASS_HEADER,
  CLASS_NAME,
  MINUTE,
  ask,
  byHand,
  context,
  createItem,
  cron,
  fakeGoogle,
  flush,
  freshRelay,
  hostOf,
  itemRow,
  jobsOf,
  setFault,
  sittingRow,
  start,
  subsOf,
} from './sheets-helpers.ts';
import type { Ctx } from './sheets-helpers.ts';

let ctx: Ctx;

beforeEach(async () => {
  await freshRelay();
  ctx = context();
});

async function ready(name = CLASS_NAME) {
  const item = await createItem(ctx, 'class', name);
  const sid = await start(ctx, item.id);
  await flush(ctx, item.id);
  const ssId = (await itemRow(item.id))!.spreadsheet_id!;
  const sheetId = (await sittingRow(sid))!.sheet_id!;
  return { ...item, sid, ssId, sheetId };
}

/** Queue rows without writing them (write fault), so the next flush writes them all. */
async function queue(it0: { code: string; sid: string }, texts: string[]): Promise<void> {
  await setFault({ kind: 'transient', untilMs: ctx.clock.now() + 1, methods: ['writeRows'] });
  for (const t of texts) await ask(ctx, it0.code, it0.sid, t);
  ctx.clock.advance(MINUTE);
}

const tabs = async (ssId: string) => (await fakeGoogle()).spreadsheets.find((s) => s.id === ssId)?.tabs ?? [];

describe('US-071 tab or spreadsheet changed by hand', () => {
  it('US-071-AC1: a write that fails with tab_missing, when findTabTitle(sheetId) gives a new title, stores the title and retries once', async () => {
    const it0 = await ready();
    await byHand.renameTab(it0.ssId, it0.sheetId, 'Tuesday group');
    await queue(it0, ['After the rename?']);
    ctx.rec.calls.length = 0;
    await flush(ctx, it0.id);
    expect(ctx.rec.calls.map((c) => [c.method, c.error ?? 'ok'])).toEqual([
      ['writeRows', 'tab_missing'],
      ['findTabTitle', 'ok'],
      ['writeRows', 'ok'],
    ]);
    expect(ctx.rec.calls[1]!.args).toEqual([it0.ssId, it0.sheetId]);
    expect(await sittingRow(it0.sid)).toMatchObject({ tab_title: 'Tuesday group', sheet_id: it0.sheetId });
    const tab = (await tabs(it0.ssId)).find((t) => t.sheetId === it0.sheetId)!;
    expect(tab.rows['2']![3]).toBe('After the rename?');
    expect((await subsOf(it0.id))[0]!.sheet_status).toBe('written');
    const live = await json<{ sitting: { tabTitle: string } }>(await hostOf(ctx).get(`/api/items/${it0.id}/live`));
    expect(live.sitting.tabTitle).toBe('Tuesday group');
  });

  it('US-071-AC1: the retry happens once; a second tab_missing backs off instead of looping', async () => {
    const it0 = await ready();
    await byHand.renameTab(it0.ssId, it0.sheetId, 'Tuesday group');
    await queue(it0, ['Q?']);
    ctx.rec.calls.length = 0;
    ctx.rec.fail('writeRows', 'tab_missing', 5);
    await flush(ctx, it0.id);
    expect(ctx.rec.calls.map((c) => c.method)).toEqual(['writeRows', 'findTabTitle', 'writeRows']);
    expect((await subsOf(it0.id))[0]).toMatchObject({ sheet_status: 'pending', attempts: 2 });
  });

  it('US-071-AC2: a deleted tab is recreated by ensureTab with the stored title and header; pending rows go to their row numbers', async () => {
    const it0 = await ready();
    await ask(ctx, it0.code, it0.sid, 'Written before the delete');
    expect((await subsOf(it0.id))[0]!.sheet_status).toBe('written');
    await byHand.deleteTab(it0.ssId, it0.sheetId);
    await queue(it0, ['Third row?', 'Fourth row?']);
    ctx.rec.calls.length = 0;
    await flush(ctx, it0.id);
    expect(ctx.rec.calls.map((c) => [c.method, c.error ?? 'ok'])).toEqual([
      ['writeRows', 'tab_missing'],
      ['findTabTitle', 'ok'],
      ['ensureTab', 'ok'],
      ['writeRows', 'ok'],
    ]);
    expect(ctx.rec.calls[2]!.args).toEqual([it0.ssId, '1 Dec 2026', CLASS_HEADER]);
    const recreated = (await tabs(it0.ssId)).find((t) => t.title === '1 Dec 2026')!;
    expect(recreated.sheetId).not.toBe(it0.sheetId);
    expect(recreated.frozenRows).toBe(1);
    expect(recreated.rows).toEqual({
      '1': CLASS_HEADER,
      '3': ['1 Dec 2026', '7:30:00 pm', CLASS_NAME, 'Third row?'],
      '4': ['1 Dec 2026', '7:30:00 pm', CLASS_NAME, 'Fourth row?'],
    });
    expect(await sittingRow(it0.sid)).toMatchObject({ sheet_id: recreated.sheetId, tab_title: '1 Dec 2026' });
    expect((await subsOf(it0.id)).map((s) => s.sheet_status)).toEqual(['written', 'written', 'written']);
  });

  it('US-071-AC3: a spreadsheet gone (not_found) marks the item "missing", pauses its jobs, keeps its rows queued, and other items keep flushing', async () => {
    const a = await ready(CLASS_NAME);
    const b = await ready('Business Law, Thursday');
    await byHand.deleteSpreadsheet(a.ssId);
    await setFault({ kind: 'transient', untilMs: ctx.clock.now() + 1, methods: ['writeRows'] });
    await ask(ctx, a.code, a.sid, 'Lost sheet?');
    await ask(ctx, b.code, b.sid, 'Other item?');
    ctx.clock.advance(MINUTE);
    await cron(ctx);
    expect(await itemRow(a.id)).toMatchObject({ spreadsheet_state: 'missing', spreadsheet_id: a.ssId });
    expect((await subsOf(a.id))[0]).toMatchObject({ sheet_status: 'pending' });
    expect((await subsOf(b.id))[0]).toMatchObject({ sheet_status: 'written' });
    const item = await json<{ spreadsheetState: string }>(await hostOf(ctx).get(`/api/items/${a.id}`));
    expect(item.spreadsheetState).toBe('missing');

    // Paused: a new job and more rows for the missing item make no Google call, now or later.
    await hostOf(ctx).patch(`/api/items/${a.id}`, { name: 'Contracts 102' });
    await ask(ctx, a.code, a.sid, 'Still accepted?');
    ctx.rec.calls.length = 0;
    for (let i = 0; i < 3; i++) {
      ctx.clock.advance(31 * MINUTE);
      await cron(ctx);
      await flush(ctx, a.id);
    }
    expect(ctx.rec.calls.filter((c) => (c.args[0] as string) === a.ssId)).toEqual([]);
    expect((await jobsOf(a.id)).find((j) => j.kind === 'rename_spreadsheet')).toMatchObject({ status: 'pending', attempts: 0 });
    expect((await subsOf(a.id)).map((s) => s.sheet_status)).toEqual(['pending', 'pending']);
  });

  it('US-071-AC3: not_found from ensure_tab or rename also marks the item missing', async () => {
    const item = await createItem(ctx, 'class', CLASS_NAME);
    await flush(ctx, item.id);
    const ssId = (await itemRow(item.id))!.spreadsheet_id!;
    await byHand.deleteSpreadsheet(ssId);
    await start(ctx, item.id);
    await flush(ctx, item.id);
    expect((await itemRow(item.id))!.spreadsheet_state).toBe('missing');
    expect((await jobsOf(item.id))[1]).toMatchObject({ kind: 'ensure_tab', status: 'pending' });
  });

  it('US-071-AC3: a missing Drive folder is not a missing spreadsheet: the folder cache is dropped and creation retries', async () => {
    const a = await createItem(ctx, 'class', CLASS_NAME);
    await flush(ctx, a.id);
    const folderId = (await fakeGoogle()).folders[0]!.id;
    const b = await createItem(ctx, 'class', 'Business Law, Thursday');
    ctx.rec.fail('createSpreadsheet', 'not_found');
    await flush(ctx, b.id);
    expect((await itemRow(b.id))!.spreadsheet_state).toBe('pending');
    expect((await jobsOf(b.id))[0]).toMatchObject({ status: 'pending', attempts: 1 });
    ctx.clock.advance(MINUTE);
    await flush(ctx, b.id);
    expect(ctx.rec.count('ensureFolder')).toBe(2);
    expect((await itemRow(b.id))!.spreadsheet_state).toBe('ready');
    expect((await fakeGoogle()).folders.map((f) => f.id)).toEqual([folderId]);
  });
});
