// SC-12 Sheets driver interface (Area K). The flush engine talks to Google only through this.

export type SheetsErrorKind = 'auth' | 'rate' | 'not_found' | 'tab_missing' | 'transient' | 'invalid';

export const SHEETS_ERROR_KINDS: readonly SheetsErrorKind[] = ['auth', 'rate', 'not_found', 'tab_missing', 'transient', 'invalid'];

/** Every driver failure. `message` is built from Google's status and error text, never from a request. */
export class SheetsError extends Error {
  constructor(
    readonly kind: SheetsErrorKind,
    message: string,
  ) {
    super(message);
    this.name = 'SheetsError';
  }
}

export interface TabRef {
  sheetId: number;
  title: string;
}

export interface SheetRow {
  rowNumber: number;
  values: string[];
}

export interface SheetsDriver {
  ensureFolder(name: string): Promise<{ folderId: string }>;
  createSpreadsheet(title: string, folderId: string): Promise<{ spreadsheetId: string; url: string }>;
  renameSpreadsheet(spreadsheetId: string, title: string): Promise<void>;
  ensureTab(spreadsheetId: string, desiredTitle: string, header: string[]): Promise<TabRef>;
  writeRows(spreadsheetId: string, tab: TabRef, rows: SheetRow[]): Promise<void>;
  findTabTitle(spreadsheetId: string, sheetId: number): Promise<string | null>;
  refreshToken(): Promise<void>;
}

export type SheetsMethod = keyof SheetsDriver;

export const SHEETS_METHODS: readonly SheetsMethod[] = [
  'ensureFolder',
  'createSpreadsheet',
  'renameSpreadsheet',
  'ensureTab',
  'writeRows',
  'findTabTitle',
  'refreshToken',
];

/**
 * One mutation a driver made, for the US-073-AC2 contract test. Reads (listing folders, reading
 * tab titles) are not operations. Both drivers report the same shapes.
 */
export interface SheetsOp {
  method: 'createFolder' | 'createSpreadsheet' | 'addSheet' | 'writeValues' | 'renameSpreadsheet';
  spreadsheet: string | null;
  range: string | null;
  values: string[][] | null;
}
