// Helpers for the Google worker tests: items and sittings made through the host API, submissions
// through the phone API, the fake sheet read through GET /__dev/sheets, and a call recorder that
// wraps whatever driver the relay selects.
import { createExecutionContext, createScheduledController, env, waitOnExecutionContext } from 'cloudflare:test';
import { eventQuestions, KEY_NORMALISED } from '../../../fixtures/index.ts';
import { workspaceFixture } from '../../../fixtures/seed.ts';
import { scheduled } from '../src/cron.ts';
import type { Env } from '../src/env.ts';
import type { SheetsDriver, SheetsMethod } from '../src/sheets/driver.ts';
import { SHEETS_METHODS } from '../src/sheets/driver.ts';
import { flushItem } from '../src/sheets/flush.ts';
import type { FlushOptions } from '../src/sheets/flush.ts';
import { buildEnv, fixedClock, host, json, phone, rawFetch, resetTables, seedAsOwner } from './helpers.ts';
import type { FakeClock, TestHooks } from './helpers.ts';

export const db = env.DB;
export const ALL_TABLES = ['sheet_jobs', 'submissions', 'sittings', 'form_questions', 'items', 'rate_counters', 'fake_sheets', 'kv', 'google_state'];
export const CLASS_NAME = 'Contracts 101, Tuesday evening';
export const EVENT_NAME = 'Annual Community Dinner';
export const CLASS_HEADER = ['Date', 'Time', 'Class name', 'Question'];
export const EVENT_HEADER = ['Date', 'Time', 'Event name', ...eventQuestions.map((q) => q.text)];

/** Setup: an empty relay with the workspace fixture. */
export async function freshRelay(): Promise<void> {
  await resetTables(db, [...ALL_TABLES, 'workspace']);
  await seedAsOwner(db, workspaceFixture());
}

export interface Call {
  method: SheetsMethod;
  args: unknown[];
  error?: string;
}

/** Wraps the selected driver; records every call and can make one method fail. */
export class Recorder {
  readonly calls: Call[] = [];
  private failures: { method: SheetsMethod; kind: string; times: number; afterSuccess?: boolean }[] = [];
  /** Awaited before each call of `method` (lets a test hold a flush mid-way). */
  gates = new Map<SheetsMethod, () => Promise<void>>();

  wrap = (inner: unknown): unknown => {
    const d = inner as SheetsDriver;
    const out: Record<string, unknown> = {};
    for (const m of SHEETS_METHODS) {
      out[m] = async (...args: unknown[]) => {
        const call: Call = { method: m, args };
        this.calls.push(call);
        await this.gates.get(m)?.();
        const f = this.failures.find((x) => x.method === m && x.times > 0);
        if (f && !f.afterSuccess) {
          f.times -= 1;
          call.error = f.kind;
          const { SheetsError } = await import('../src/sheets/driver.ts');
          throw new SheetsError(f.kind as never, `injected ${f.kind}`);
        }
        let result: unknown;
        try {
          result = await (d[m] as (...a: unknown[]) => Promise<unknown>)(...args);
        } catch (err) {
          call.error = (err as { kind?: string }).kind ?? 'thrown';
          throw err;
        }
        if (f && f.afterSuccess) {
          // The call reached Google, but the answer was lost (US-069-AC5 replay).
          f.times -= 1;
          call.error = f.kind;
          const { SheetsError } = await import('../src/sheets/driver.ts');
          throw new SheetsError(f.kind as never, `injected ${f.kind} after the write`);
        }
        return result;
      };
    }
    return out as unknown as SheetsDriver;
  };

  fail(method: SheetsMethod, kind: string, times = 1, afterSuccess = false): void {
    this.failures.push({ method, kind, times, afterSuccess });
  }

  count(method: SheetsMethod): number {
    return this.calls.filter((c) => c.method === method).length;
  }
}

export interface Ctx {
  clock: FakeClock;
  rec: Recorder;
  hooks: TestHooks;
}

export function context(start?: number, hooks: TestHooks = {}): Ctx {
  const clock = fixedClock(start);
  const rec = new Recorder();
  return { clock, rec, hooks: { sheets: rec.wrap, ...hooks } };
}

export function envOf(ctx: Ctx, vars?: Record<string, unknown>): Env {
  return buildEnv({ clock: ctx.clock, hooks: ctx.hooks, vars }) as unknown as Env;
}

export const hostOf = (ctx: Ctx) => host(KEY_NORMALISED, { clock: ctx.clock, hooks: ctx.hooks });

export async function createItem(ctx: Ctx, kind: 'class' | 'event', name: string): Promise<{ id: string; code: string }> {
  const res = await hostOf(ctx).post('/api/items', { kind, name });
  if (res.status !== 201) throw new Error(`create ${res.status} ${await res.text()}`);
  return json<{ id: string; code: string }>(res);
}

/** The B5 event form, put through the form route. */
export async function putEventForm(ctx: Ctx, itemId: string, questions = eventQuestions): Promise<void> {
  const item = await json<{ form: { version: number } }>(await hostOf(ctx).get(`/api/items/${itemId}`));
  const res = await hostOf(ctx).put(`/api/items/${itemId}/form`, {
    title: EVENT_NAME,
    description: '',
    version: item.form.version,
    questions: questions.map((q) => ({ text: q.text, type: q.type, required: q.required, options: [...q.options] })),
  });
  if (res.status !== 200) throw new Error(`form ${res.status} ${await res.text()}`);
}

export async function start(ctx: Ctx, itemId: string): Promise<string> {
  const res = await hostOf(ctx).post(`/api/items/${itemId}/session/start`);
  if (res.status !== 200) throw new Error(`start ${res.status} ${await res.text()}`);
  return (await json<{ sitting: { id: string } }>(res)).sitting.id;
}

export async function stop(ctx: Ctx, itemId: string): Promise<void> {
  await hostOf(ctx).post(`/api/items/${itemId}/session/stop`);
}

let serial = 0;
const hex32 = (n: number, fill: string) => n.toString(16).padStart(32, fill);

/** One phone submission; each gets its own device and address so SC-13 limits never interfere. */
export async function submit(ctx: Ctx, code: string, body: Record<string, unknown>): Promise<Response> {
  serial += 1;
  return phone(code, {
    clock: ctx.clock,
    hooks: ctx.hooks,
    deviceId: hex32(serial, 'd'),
    address: `198.51.${(serial >> 8) & 255}.${serial & 255}`,
  }).post(`/api/public/items/${code}/submissions`, { submissionId: hex32(serial, 'a'), ...body });
}

export async function ask(ctx: Ctx, code: string, sittingId: string, text: string): Promise<Response> {
  const res = await submit(ctx, code, { sittingId, text });
  if (res.status !== 201) throw new Error(`submit ${res.status} ${await res.text()}`);
  return res;
}

export async function flush(ctx: Ctx, itemId: string, opts?: FlushOptions): Promise<void> {
  const ec = createExecutionContext();
  await flushItem(envOf(ctx), itemId, opts);
  await waitOnExecutionContext(ec);
}

/** Runs the cron as the runtime would, at the context clock's time. */
export async function cron(ctx: Ctx, expression = '* * * * *', vars?: Record<string, unknown>): Promise<void> {
  const ec = createExecutionContext();
  await scheduled(createScheduledController({ scheduledTime: ctx.clock.now(), cron: expression }), envOf(ctx, vars), ec);
  await waitOnExecutionContext(ec);
}

export interface FakeTab {
  sheetId: number;
  title: string;
  frozenRows: number;
  rows: Record<string, string[]>;
}
export interface FakeSpreadsheet {
  id: string;
  title: string;
  folderId: string;
  url: string;
  tabs: FakeTab[];
}

/** The fake Google state, read through GET /__dev/sheets. */
export async function fakeGoogle(): Promise<{ folders: { id: string; name: string }[]; spreadsheets: FakeSpreadsheet[] }> {
  const res = await rawFetch('GET', '/__dev/sheets');
  if (res.status !== 200) throw new Error(`dev surface ${res.status}`);
  return json(res);
}

export async function fakeTab(spreadsheetId: string, title: string): Promise<FakeTab | undefined> {
  return (await fakeGoogle()).spreadsheets.find((s) => s.id === spreadsheetId)?.tabs.find((t) => t.title === title);
}

export async function setFault(body: unknown): Promise<void> {
  const res = await rawFetch('POST', '/__dev/sheets/faults', { body });
  if (res.status !== 200) throw new Error(`fault ${res.status}`);
}

export const itemRow = (id: string) =>
  db.prepare('SELECT spreadsheet_id, spreadsheet_url, spreadsheet_state, flush_lease_until FROM items WHERE id = ?').bind(id).first<{
    spreadsheet_id: string | null;
    spreadsheet_url: string | null;
    spreadsheet_state: string;
    flush_lease_until: number | null;
  }>();

export const sittingRow = (id: string) =>
  db.prepare('SELECT tab_title, sheet_id, next_row FROM sittings WHERE id = ?').bind(id).first<{ tab_title: string; sheet_id: number | null; next_row: number }>();

export const jobsOf = async (itemId: string) =>
  (
    await db
      .prepare('SELECT kind, status, attempts, next_attempt_at, last_error FROM sheet_jobs WHERE item_id = ? ORDER BY created_at, kind')
      .bind(itemId)
      .all<{ kind: string; status: string; attempts: number; next_attempt_at: number | null; last_error: string | null }>()
  ).results;

export const subsOf = async (itemId: string) =>
  (
    await db
      .prepare('SELECT row_number, sheet_status, attempts, next_attempt_at, written_at, last_error FROM submissions WHERE item_id = ? ORDER BY row_number')
      .bind(itemId)
      .all<{ row_number: number; sheet_status: string; attempts: number; next_attempt_at: number | null; written_at: number | null; last_error: string | null }>()
  ).results;

export const googleRow = () => db.prepare('SELECT * FROM google_state WHERE id = 1').first<Record<string, unknown>>();

export const MINUTE = 60_000;

/**
 * Someone editing the spreadsheet by hand in Google. These write fake_sheets directly because
 * they stand for a person acting outside the relay, not for relay state.
 */
export const byHand = {
  renameTab: (spreadsheetId: string, sheetId: number, title: string) =>
    db.prepare('UPDATE fake_sheets SET title = ? WHERE spreadsheet_id = ? AND sheet_id = ?').bind(title, spreadsheetId, sheetId).run(),
  deleteTab: (spreadsheetId: string, sheetId: number) =>
    db.prepare('DELETE FROM fake_sheets WHERE spreadsheet_id = ? AND sheet_id = ?').bind(spreadsheetId, sheetId).run(),
  deleteSpreadsheet: (spreadsheetId: string) => db.prepare('DELETE FROM fake_sheets WHERE spreadsheet_id = ?').bind(spreadsheetId).run(),
};
