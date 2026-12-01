// The real Google driver: OAuth refresh-token exchange, Sheets v4 and Drive v3 (scope drive.file).
import type { Clock } from '../clock.ts';
import type { SheetRow, SheetsDriver, TabRef } from './driver.ts';

const TODO = (): never => {
  throw new Error('not implemented');
};

export interface GoogleCredentials {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}

export class RealSheetsDriver implements SheetsDriver {
  constructor(
    readonly db: D1Database,
    readonly clock: Clock,
    readonly credentials: GoogleCredentials,
    readonly fetchImpl: typeof fetch,
  ) {}
  ensureFolder(_name: string): Promise<{ folderId: string }> {
    return TODO();
  }
  createSpreadsheet(_title: string, _folderId: string): Promise<{ spreadsheetId: string; url: string }> {
    return TODO();
  }
  renameSpreadsheet(_spreadsheetId: string, _title: string): Promise<void> {
    return TODO();
  }
  ensureTab(_spreadsheetId: string, _desiredTitle: string, _header: string[]): Promise<TabRef> {
    return TODO();
  }
  writeRows(_spreadsheetId: string, _tab: TabRef, _rows: SheetRow[]): Promise<void> {
    return TODO();
  }
  findTabTitle(_spreadsheetId: string, _sheetId: number): Promise<string | null> {
    return TODO();
  }
  refreshToken(): Promise<void> {
    return TODO();
  }
}
