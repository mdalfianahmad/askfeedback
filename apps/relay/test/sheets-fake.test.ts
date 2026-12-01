// US-073-AC1 fake driver in fake_sheets; US-073-AC2 contract with the real driver; US-066-AC4/AC5
// and US-076-AC1 (fake half).
import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Env } from '../src/env.ts';
import { SheetsError } from '../src/sheets/driver.ts';
import type { SheetsDriver, SheetsOp } from '../src/sheets/driver.ts';
import { FakeSheetsDriver } from '../src/sheets/fake.ts';
import { RealSheetsDriver } from '../src/sheets/real.ts';
import { driverFor } from '../src/sheets/select.ts';
import { GoogleStub, normaliseOps, opsFromRequests } from './google-stub.ts';
import { buildEnv, fixedClock, resetTables } from './helpers.ts';

const db = env.DB;
const HEADER = ['Date', 'Time', 'Class name', 'Question'];
const NAME = 'Contracts 101, Tuesday evening';

interface FakeRow {
  spreadsheet_id: string;
  sheet_id: number;
  title: string;
  cells_json: string;
  meta_json: string;
}
const fakeRows = async () => (await db.prepare('SELECT * FROM fake_sheets ORDER BY spreadsheet_id, sheet_id').all<FakeRow>()).results;
const tabCells = async (ss: string, sheetId: number) =>
  JSON.parse((await db.prepare('SELECT cells_json FROM fake_sheets WHERE spreadsheet_id = ? AND sheet_id = ?').bind(ss, sheetId).first<{ cells_json: string }>())!.cells_json) as Record<string, string[]>;

let fake: FakeSheetsDriver;

beforeEach(async () => {
  await resetTables(db, ['fake_sheets', 'kv']);
  fake = new FakeSheetsDriver(db, fixedClock(), 'http://localhost:8787');
});

async function newSheet(d: SheetsDriver = fake): Promise<string> {
  const { folderId } = await d.ensureFolder('Ask & Feedback');
  return (await d.createSpreadsheet(NAME, folderId)).spreadsheetId;
}

describe('US-073-AC1 fake driver', () => {
  it('US-073-AC1: GOOGLE_DRIVER=fake selects a driver that stores folders, spreadsheets, tabs and cells in fake_sheets', async () => {
    const d = driverFor(buildEnv() as unknown as Env, fixedClock());
    expect(d).toBeInstanceOf(FakeSheetsDriver);
    const { folderId } = await d!.ensureFolder('Ask & Feedback');
    const { spreadsheetId, url } = await d!.createSpreadsheet(NAME, folderId);
    const tab = await d!.ensureTab(spreadsheetId, '1 Dec 2026', HEADER);
    await d!.writeRows(spreadsheetId, tab, [{ rowNumber: 2, values: ['1 Dec 2026', '7:48:05 pm', NAME, 'Q?'] }]);
    const rows = await fakeRows();
    const meta = rows.map((r) => ({ id: r.spreadsheet_id, sheetId: r.sheet_id, title: r.title, type: (JSON.parse(r.meta_json) as { type: string }).type }));
    expect(meta).toEqual(
      expect.arrayContaining([
        { id: folderId, sheetId: -2, title: 'Ask & Feedback', type: 'folder' },
        { id: spreadsheetId, sheetId: -1, title: NAME, type: 'spreadsheet' },
        { id: spreadsheetId, sheetId: 0, title: 'Sheet1', type: 'tab' },
        { id: spreadsheetId, sheetId: tab.sheetId, title: '1 Dec 2026', type: 'tab' },
      ]),
    );
    expect(rows).toHaveLength(4);
    expect(await tabCells(spreadsheetId, tab.sheetId)).toEqual({ '1': HEADER, '2': ['1 Dec 2026', '7:48:05 pm', NAME, 'Q?'] });
    expect(url).toBe(`http://localhost:8787/__dev/sheets?spreadsheet=${spreadsheetId}`);
  });

  it('US-073-AC1: GOOGLE_DRIVER=real selects the real driver', () => {
    const vars = { GOOGLE_DRIVER: 'real', GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret', GOOGLE_REFRESH_TOKEN: 'token' };
    expect(driverFor(buildEnv({ vars }) as unknown as Env, fixedClock())).toBeInstanceOf(RealSheetsDriver);
  });

  it('US-073-AC1: the folder is found again by name, an unknown spreadsheet is not_found, a missing tab title is tab_missing', async () => {
    const a = await fake.ensureFolder('Ask & Feedback');
    expect((await fake.ensureFolder('Ask & Feedback')).folderId).toBe(a.folderId);
    await expect(fake.renameSpreadsheet('nope', 'x')).rejects.toMatchObject({ kind: 'not_found' });
    await expect(fake.findTabTitle('nope', 0)).rejects.toBeInstanceOf(SheetsError);
    const id = await newSheet();
    await expect(fake.writeRows(id, { sheetId: 9, title: 'Gone' }, [{ rowNumber: 2, values: ['x'] }])).rejects.toMatchObject({ kind: 'tab_missing' });
    expect(await fake.findTabTitle(id, 9)).toBeNull();
    expect(await fake.findTabTitle(id, 0)).toBe('Sheet1');
  });

  it('US-073-AC1: rows overwrite their fixed row; nothing is appended', async () => {
    const id = await newSheet();
    const tab = await fake.ensureTab(id, '1 Dec 2026', HEADER);
    await fake.writeRows(id, tab, [{ rowNumber: 3, values: ['a'] }]);
    await fake.writeRows(id, tab, [{ rowNumber: 3, values: ['b'] }]);
    expect(await tabCells(id, tab.sheetId)).toEqual({ '1': HEADER, '3': ['b'] });
  });
});

describe('US-066 and US-076, fake driver half', () => {
  it('US-066-AC4: fake: a taken title gives the next free "(n)"', async () => {
    const id = await newSheet();
    expect((await fake.ensureTab(id, '1 Dec 2026', HEADER)).title).toBe('1 Dec 2026');
    expect((await fake.ensureTab(id, '1 Dec 2026', HEADER)).title).toBe('1 Dec 2026 (2)');
    expect((await fake.ensureTab(id, '1 Dec 2026', HEADER)).title).toBe('1 Dec 2026 (3)');
    expect((await fake.ensureTab(id, '1 Dec 2026 (2)', HEADER)).title).toBe('1 Dec 2026 (4)');
  });

  it('US-066-AC5: fake: row 1 holds the header and is frozen', async () => {
    const id = await newSheet();
    const tab = await fake.ensureTab(id, '1 Dec 2026', HEADER);
    const row = await db.prepare('SELECT cells_json, meta_json FROM fake_sheets WHERE spreadsheet_id = ? AND sheet_id = ?').bind(id, tab.sheetId).first<FakeRow>();
    expect(JSON.parse(row!.cells_json)).toEqual({ '1': HEADER });
    expect(JSON.parse(row!.meta_json)).toMatchObject({ frozenRows: 1 });
  });

  it('US-076-AC1: fake: =IMPORTXML(...) reaches the fake sheet unchanged', async () => {
    const id = await newSheet();
    const tab = await fake.ensureTab(id, '1 Dec 2026', HEADER);
    const evil = '=IMPORTXML("http://x","//a")';
    await fake.writeRows(id, tab, [{ rowNumber: 2, values: ['1 Dec 2026', '7:48:05 pm', NAME, evil] }]);
    expect((await tabCells(id, tab.sheetId))['2']![3]).toBe(evil);
  });
});

describe('US-073-AC2 contract: fake and real drivers record the same operations', () => {
  async function scenario(d: SheetsDriver): Promise<string[]> {
    const { folderId } = await d.ensureFolder('Ask & Feedback');
    const { spreadsheetId } = await d.createSpreadsheet(NAME, folderId);
    const tab = await d.ensureTab(spreadsheetId, '1 Dec 2026', HEADER);
    await d.writeRows(spreadsheetId, tab, [
      { rowNumber: 2, values: ['1 Dec 2026', '7:48:05 pm', NAME, 'Is silence acceptance?'] },
      { rowNumber: 3, values: ['1 Dec 2026', '7:49:10 pm', NAME, 'What is consideration?'] },
      { rowNumber: 4, values: ['1 Dec 2026', '7:50:00 pm', NAME, '=1+1'] },
    ]);
    await d.renameSpreadsheet(spreadsheetId, 'Contracts 101, Wednesday');
    return [folderId, spreadsheetId];
  }

  it('US-073-AC2: create, tab, write 3 rows, rename: equal (method, spreadsheet, range, values) after normalising ids', async () => {
    const fakeOps: SheetsOp[] = [];
    const fakeIds = await scenario(new FakeSheetsDriver(db, fixedClock(), 'http://localhost:8787', (op) => fakeOps.push(op)));
    await resetTables(db, ['kv']);
    const stub = new GoogleStub();
    const realIds = await scenario(new RealSheetsDriver(db, fixedClock(), { clientId: 'a', clientSecret: 'b', refreshToken: 'c' }, stub.fetch));
    const realOps = opsFromRequests(stub.requests);

    const fakeNorm = normaliseOps(fakeOps, fakeIds);
    expect(fakeNorm).toEqual(normaliseOps(realOps, realIds));
    // The log is not trivially empty: the whole scenario is in it.
    expect(fakeNorm.map((o) => o.method)).toEqual(['createFolder', 'createSpreadsheet', 'addSheet', 'writeValues', 'writeValues', 'renameSpreadsheet']);
    expect(fakeNorm[4]).toEqual({
      method: 'writeValues',
      spreadsheet: 'ID2',
      range: "'1 Dec 2026'!A2:D4",
      values: [
        ['1 Dec 2026', '7:48:05 pm', NAME, 'Is silence acceptance?'],
        ['1 Dec 2026', '7:49:10 pm', NAME, 'What is consideration?'],
        ['1 Dec 2026', '7:50:00 pm', NAME, '=1+1'],
      ],
    });
  });
});
