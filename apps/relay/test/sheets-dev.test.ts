// US-073-AC4 the fake-Google dev surface and its two-condition gate.
import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Env } from '../src/env.ts';
import { devSurfaceEnabled } from '../src/sheets/dev.ts';
import { driverFor } from '../src/sheets/select.ts';
import { buildEnv, fixedClock, json, rawFetch, resetTables } from './helpers.ts';
import type { CallOptions } from './helpers.ts';

const db = env.DB;
const PROD = { PUBLIC_BASE_URL: 'https://relay.example.org' };
const COMBOS: { name: string; vars: Record<string, unknown> }[] = [
  { name: 'development + fake', vars: { ENVIRONMENT: 'development', GOOGLE_DRIVER: 'fake' } },
  { name: 'development + real', vars: { ENVIRONMENT: 'development', GOOGLE_DRIVER: 'real' } },
  { name: 'production + real', vars: { ENVIRONMENT: 'production', GOOGLE_DRIVER: 'real', ...PROD } },
  { name: 'production + fake', vars: { ENVIRONMENT: 'production', GOOGLE_DRIVER: 'fake', ...PROD } },
];

const get = (opts: CallOptions = {}) => rawFetch('GET', '/__dev/sheets', opts);
const setFault = (body: unknown, opts: CallOptions = {}) => rawFetch('POST', '/__dev/sheets/faults', { body, ...opts });

beforeEach(async () => {
  await resetTables(db, ['fake_sheets', 'kv']);
});

describe('US-073-AC4 the dev surface gate', () => {
  it('US-073-AC4: the gate is open only for ENVIRONMENT=development with GOOGLE_DRIVER=fake (all four combinations)', () => {
    expect(COMBOS.map((c) => [c.name, devSurfaceEnabled(c.vars as { ENVIRONMENT: string; GOOGLE_DRIVER: string })])).toEqual([
      ['development + fake', true],
      ['development + real', false],
      ['production + real', false],
      ['production + fake', false],
    ]);
  });

  it('US-073-AC4: development + fake: both routes respond with X-Dev-Surface: fake-google', async () => {
    const g = await get();
    expect(g.status).toBe(200);
    expect(g.headers.get('X-Dev-Surface')).toBe('fake-google');
    const f = await setFault({ kind: 'transient', untilMs: Date.parse('2026-12-01T11:40:00Z') });
    expect(f.status).toBe(200);
    expect(f.headers.get('X-Dev-Surface')).toBe('fake-google');
  });

  it.each(COMBOS.slice(1, 3))('US-073-AC4: $name: both routes return 404 and no dev header', async ({ vars }) => {
    for (const res of [await get({ vars }), await setFault({ kind: 'rate', untilMs: 1 }, { vars })]) {
      expect(res.status).toBe(404);
      expect(res.headers.get('X-Dev-Surface')).toBeNull();
      expect((await json<{ error: { code: string } }>(res)).error.code).toBe('NOT_FOUND');
    }
    expect(await db.prepare('SELECT COUNT(*) AS n FROM fake_sheets').first('n')).toBe(0);
  });

  it('US-073-AC4: production + fake: never served (the US-088-AC1 guard answers 500 MISCONFIGURED first) and no fault is stored', async () => {
    const vars = COMBOS[3]!.vars;
    for (const res of [await get({ vars }), await setFault({ kind: 'rate', untilMs: 1 }, { vars })]) {
      expect(res.status).toBe(500);
      expect(res.headers.get('X-Dev-Surface')).toBeNull();
      expect((await json<{ error: { code: string } }>(res)).error.code).toBe('MISCONFIGURED');
    }
    expect(await db.prepare('SELECT COUNT(*) AS n FROM fake_sheets').first('n')).toBe(0);
  });
});

describe('US-073-AC4 what the dev surface does', () => {
  it('US-073-AC4: GET /__dev/sheets lists folders, spreadsheets, tabs with cells, and the fault', async () => {
    const d = driverFor(buildEnv() as unknown as Env, fixedClock())!;
    const { folderId } = await d.ensureFolder('Ask & Feedback');
    const { spreadsheetId } = await d.createSpreadsheet('Contracts 101, Tuesday evening', folderId);
    const tab = await d.ensureTab(spreadsheetId, '1 Dec 2026', ['Date', 'Time', 'Class name', 'Question']);
    await d.writeRows(spreadsheetId, tab, [{ rowNumber: 2, values: ['1 Dec 2026', '7:48:05 pm', 'Contracts 101, Tuesday evening', 'Q?'] }]);
    const body = await json(await get());
    expect(body).toEqual({
      fault: null,
      folders: [{ id: folderId, name: 'Ask & Feedback' }],
      spreadsheets: [
        {
          id: spreadsheetId,
          title: 'Contracts 101, Tuesday evening',
          folderId,
          url: `http://localhost:8787/__dev/sheets?spreadsheet=${spreadsheetId}`,
          tabs: [
            { sheetId: 0, title: 'Sheet1', frozenRows: 0, rows: {} },
            { sheetId: tab.sheetId, title: '1 Dec 2026', frozenRows: 1, rows: { '1': ['Date', 'Time', 'Class name', 'Question'], '2': ['1 Dec 2026', '7:48:05 pm', 'Contracts 101, Tuesday evening', 'Q?'] } },
          ],
        },
      ],
    });
  });

  it('US-073-AC4: POST /__dev/sheets/faults makes the fake driver fail with that kind until untilMs on the clock, then recover', async () => {
    const until = Date.parse('2026-12-01T11:40:00Z');
    const res = await setFault({ kind: 'transient', untilMs: until, methods: ['writeRows'] });
    expect(await json(res)).toEqual({ fault: { kind: 'transient', untilMs: until, methods: ['writeRows'] } });
    expect((await json<{ fault: unknown }>(await get())).fault).toEqual({ kind: 'transient', untilMs: until, methods: ['writeRows'] });

    const clock = fixedClock();
    const d = driverFor(buildEnv({ clock }) as unknown as Env, clock)!;
    const { folderId } = await d.ensureFolder('Ask & Feedback'); // not in methods: works
    const { spreadsheetId } = await d.createSpreadsheet('X', folderId);
    const tab = await d.ensureTab(spreadsheetId, '1 Dec 2026', ['Date']);
    await expect(d.writeRows(spreadsheetId, tab, [{ rowNumber: 2, values: ['a'] }])).rejects.toMatchObject({ kind: 'transient' });
    clock.set(until - 1);
    await expect(d.writeRows(spreadsheetId, tab, [{ rowNumber: 2, values: ['a'] }])).rejects.toMatchObject({ kind: 'transient' });
    clock.set(until);
    await d.writeRows(spreadsheetId, tab, [{ rowNumber: 2, values: ['a'] }]);

    await setFault({ kind: 'auth', untilMs: until });
    clock.set(until - 1);
    await expect(d.refreshToken()).rejects.toMatchObject({ kind: 'auth' });
    await setFault({ kind: null });
    await d.refreshToken();
    expect((await json<{ fault: unknown }>(await get())).fault).toBeNull();
  });

  it.each([
    { kind: 'boom', untilMs: 1 },
    { kind: 'rate' },
    { kind: 'rate', untilMs: -1 },
    { kind: 'rate', untilMs: 1, methods: ['dropTable'] },
    'not an object',
  ])('US-073-AC4: a malformed fault (%j) is 422 and stores nothing', async (body) => {
    const res = await setFault(body);
    expect(res.status).toBe(422);
    expect(res.headers.get('X-Dev-Surface')).toBe('fake-google');
    expect(await db.prepare('SELECT COUNT(*) AS n FROM fake_sheets').first('n')).toBe(0);
  });
});
