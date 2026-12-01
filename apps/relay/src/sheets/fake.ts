// US-073-AC1 fake Google driver: folders, spreadsheets, tabs and cells live in D1 table `fake_sheets`.
// Rows: a folder is (folderId, -2); a spreadsheet is (spreadsheetId, -1); its tabs are
// (spreadsheetId, sheetId >= 0) with cells_json {"<row>": [values]}; the injected fault is
// ('__fault__', 0). It behaves like Google where the flush engine can tell: writes address tabs by
// title, a missing title is tab_missing, an unknown spreadsheet is not_found.
import type { Clock } from '../clock.ts';
import { SHEETS_ERROR_KINDS, SHEETS_METHODS, SheetsError } from './driver.ts';
import type { SheetRow, SheetsDriver, SheetsErrorKind, SheetsMethod, SheetsOp, TabRef } from './driver.ts';
import { nextFreeTitle, quoteTitle, rowRanges } from './ranges.ts';

export const FAULT_ID = '__fault__';
const FOLDER_SHEET = -2;
const SPREADSHEET_SHEET = -1;

export interface FakeFault {
  kind: SheetsErrorKind;
  untilMs: number;
  methods?: SheetsMethod[];
}

/** Parses a POST /__dev/sheets/faults body; null clears; undefined means malformed. */
export function parseFault(raw: unknown): FakeFault | null | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const b = raw as Record<string, unknown>;
  if (b.kind === null) return null;
  if (typeof b.kind !== 'string' || !(SHEETS_ERROR_KINDS as readonly string[]).includes(b.kind)) return undefined;
  if (typeof b.untilMs !== 'number' || !Number.isSafeInteger(b.untilMs) || b.untilMs < 0) return undefined;
  const fault: FakeFault = { kind: b.kind as SheetsErrorKind, untilMs: b.untilMs };
  if (b.methods !== undefined) {
    if (!Array.isArray(b.methods) || !b.methods.every((m) => (SHEETS_METHODS as readonly unknown[]).includes(m))) return undefined;
    fault.methods = b.methods as SheetsMethod[];
  }
  return fault;
}

export async function readFault(db: D1Database): Promise<FakeFault | null> {
  const row = await db.prepare('SELECT meta_json FROM fake_sheets WHERE spreadsheet_id = ? AND sheet_id = 0').bind(FAULT_ID).first<{ meta_json: string }>();
  return row ? (JSON.parse(row.meta_json) as FakeFault) : null;
}

export async function writeFault(db: D1Database, fault: FakeFault | null): Promise<void> {
  if (fault === null) {
    await db.prepare('DELETE FROM fake_sheets WHERE spreadsheet_id = ?').bind(FAULT_ID).run();
    return;
  }
  await db
    .prepare(
      `INSERT INTO fake_sheets (spreadsheet_id, sheet_id, title, cells_json, meta_json) VALUES (?, 0, 'fault', '{}', ?)
       ON CONFLICT (spreadsheet_id, sheet_id) DO UPDATE SET meta_json = excluded.meta_json`,
    )
    .bind(FAULT_ID, JSON.stringify(fault))
    .run();
}

interface TabRow {
  sheet_id: number;
  title: string;
  cells_json: string;
  meta_json: string;
}

function fakeId(prefix: string): string {
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  return prefix + [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class FakeSheetsDriver implements SheetsDriver {
  constructor(
    readonly db: D1Database,
    readonly clock: Clock,
    readonly baseUrl: string,
    readonly record?: (op: SheetsOp) => void,
  ) {}

  private async gate(method: SheetsMethod): Promise<void> {
    const fault = await readFault(this.db);
    if (fault && this.clock.now() < fault.untilMs && (!fault.methods || fault.methods.includes(method))) {
      throw new SheetsError(fault.kind, `fake ${fault.kind} (injected)`);
    }
  }

  private async tabs(spreadsheetId: string): Promise<TabRow[]> {
    const ss = await this.db
      .prepare('SELECT 1 AS x FROM fake_sheets WHERE spreadsheet_id = ? AND sheet_id = ?')
      .bind(spreadsheetId, SPREADSHEET_SHEET)
      .first();
    if (!ss) throw new SheetsError('not_found', 'fake 404: Requested entity was not found.');
    return (
      await this.db
        .prepare('SELECT sheet_id, title, cells_json, meta_json FROM fake_sheets WHERE spreadsheet_id = ? AND sheet_id >= 0 ORDER BY sheet_id')
        .bind(spreadsheetId)
        .all<TabRow>()
    ).results;
  }

  async ensureFolder(name: string): Promise<{ folderId: string }> {
    await this.gate('ensureFolder');
    const found = await this.db
      .prepare('SELECT spreadsheet_id FROM fake_sheets WHERE sheet_id = ? AND title = ? ORDER BY spreadsheet_id LIMIT 1')
      .bind(FOLDER_SHEET, name)
      .first<{ spreadsheet_id: string }>();
    if (found) return { folderId: found.spreadsheet_id };
    const folderId = fakeId('fakefolder_');
    await this.db
      .prepare(`INSERT INTO fake_sheets (spreadsheet_id, sheet_id, title, cells_json, meta_json) VALUES (?, ?, ?, '{}', ?)`)
      .bind(folderId, FOLDER_SHEET, name, JSON.stringify({ type: 'folder' }))
      .run();
    this.record?.({ method: 'createFolder', spreadsheet: null, range: null, values: [[name]] });
    return { folderId };
  }

  async createSpreadsheet(title: string, folderId: string): Promise<{ spreadsheetId: string; url: string }> {
    await this.gate('createSpreadsheet');
    const spreadsheetId = fakeId('fakess_');
    const url = `${this.baseUrl.replace(/\/$/, '')}/__dev/sheets?spreadsheet=${spreadsheetId}`;
    const insert = `INSERT INTO fake_sheets (spreadsheet_id, sheet_id, title, cells_json, meta_json) VALUES (?, ?, ?, '{}', ?)`;
    await this.db.batch([
      this.db.prepare(insert).bind(spreadsheetId, SPREADSHEET_SHEET, title, JSON.stringify({ type: 'spreadsheet', folderId, url })),
      // Google creates every spreadsheet with one tab, "Sheet1", sheetId 0.
      this.db.prepare(insert).bind(spreadsheetId, 0, 'Sheet1', JSON.stringify({ type: 'tab', frozenRows: 0 })),
    ]);
    this.record?.({ method: 'createSpreadsheet', spreadsheet: null, range: null, values: [[title, folderId]] });
    return { spreadsheetId, url };
  }

  async renameSpreadsheet(spreadsheetId: string, title: string): Promise<void> {
    await this.gate('renameSpreadsheet');
    const res = await this.db
      .prepare('UPDATE fake_sheets SET title = ? WHERE spreadsheet_id = ? AND sheet_id = ?')
      .bind(title, spreadsheetId, SPREADSHEET_SHEET)
      .run();
    if (res.meta.changes !== 1) throw new SheetsError('not_found', 'fake 404: Requested entity was not found.');
    this.record?.({ method: 'renameSpreadsheet', spreadsheet: spreadsheetId, range: null, values: [[title]] });
  }

  async ensureTab(spreadsheetId: string, desiredTitle: string, header: string[]): Promise<TabRef> {
    await this.gate('ensureTab');
    const tabs = await this.tabs(spreadsheetId);
    const title = nextFreeTitle(desiredTitle, new Set(tabs.map((t) => t.title)));
    // Like Google, a sheetId is never given out twice, even after its tab was deleted.
    const meta = await this.db
      .prepare('SELECT meta_json FROM fake_sheets WHERE spreadsheet_id = ? AND sheet_id = ?')
      .bind(spreadsheetId, SPREADSHEET_SHEET)
      .first<{ meta_json: string }>();
    const sheetMeta = JSON.parse(meta!.meta_json) as { lastSheetId?: number };
    const sheetId = Math.max(sheetMeta.lastSheetId ?? 0, ...tabs.map((t) => t.sheet_id)) + 1;
    await this.db.batch([
      this.db
        .prepare('INSERT INTO fake_sheets (spreadsheet_id, sheet_id, title, cells_json, meta_json) VALUES (?, ?, ?, ?, ?)')
        .bind(spreadsheetId, sheetId, title, JSON.stringify({ '1': header }), JSON.stringify({ type: 'tab', frozenRows: 1 })),
      this.db
        .prepare('UPDATE fake_sheets SET meta_json = ? WHERE spreadsheet_id = ? AND sheet_id = ?')
        .bind(JSON.stringify({ ...sheetMeta, lastSheetId: sheetId }), spreadsheetId, SPREADSHEET_SHEET),
    ]);
    this.record?.({ method: 'addSheet', spreadsheet: spreadsheetId, range: title, values: null });
    for (const r of rowRanges(title, [{ rowNumber: 1, values: header }])) {
      this.record?.({ method: 'writeValues', spreadsheet: spreadsheetId, range: r.range, values: r.values });
    }
    return { sheetId, title };
  }

  async writeRows(spreadsheetId: string, tab: TabRef, rows: SheetRow[]): Promise<void> {
    await this.gate('writeRows');
    // Like Google: the range names the tab by title.
    const target = (await this.tabs(spreadsheetId)).find((t) => t.title === tab.title);
    if (!target) throw new SheetsError('tab_missing', `fake 400: Unable to parse range: ${quoteTitle(tab.title)}`);
    const cells = JSON.parse(target.cells_json) as Record<string, string[]>;
    for (const r of rows) cells[String(r.rowNumber)] = [...r.values];
    await this.db
      .prepare('UPDATE fake_sheets SET cells_json = ? WHERE spreadsheet_id = ? AND sheet_id = ?')
      .bind(JSON.stringify(cells), spreadsheetId, target.sheet_id)
      .run();
    for (const r of rowRanges(tab.title, rows)) {
      this.record?.({ method: 'writeValues', spreadsheet: spreadsheetId, range: r.range, values: r.values });
    }
  }

  async findTabTitle(spreadsheetId: string, sheetId: number): Promise<string | null> {
    await this.gate('findTabTitle');
    return (await this.tabs(spreadsheetId)).find((t) => t.sheet_id === sheetId)?.title ?? null;
  }

  async refreshToken(): Promise<void> {
    await this.gate('refreshToken');
  }
}
