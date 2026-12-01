// The real Google driver: OAuth refresh-token exchange, Sheets v4 and Drive v3 (scope drive.file).
// Request shapes follow the Google discovery documents (cited in NOTES.md, S04). Every value is
// written with valueInputOption=RAW to a fixed range; nothing uses values.append.
import type { Clock } from '../clock.ts';
import { SheetsError } from './driver.ts';
import type { SheetRow, SheetsDriver, SheetsErrorKind, TabRef } from './driver.ts';
import { nextFreeTitle, rowRanges } from './ranges.ts';

export interface GoogleCredentials {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}

export const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const SHEET_MIME = 'application/vnd.google-apps.spreadsheet';
/** kv key of the cached access token (SC-15 `kv`). */
export const TOKEN_KEY = 'google.access_token';
/** A cached token is not used in its last minute. */
const TOKEN_MARGIN_MS = 60_000;
const MAX_MESSAGE = 300;

const RATE_REASONS = new Set(['rateLimitExceeded', 'userRateLimitExceeded', 'RATE_LIMIT_EXCEEDED']);
const AUTH_GRANT_ERRORS = new Set(['invalid_grant', 'invalid_client', 'unauthorized_client']);

interface GoogleErrorBody {
  error?: string | { code?: number; message?: string; status?: string; errors?: { reason?: string }[]; details?: { reason?: string }[] };
  error_description?: string;
}

function parseBody(text: string): GoogleErrorBody {
  try {
    const v = JSON.parse(text) as unknown;
    return typeof v === 'object' && v !== null ? (v as GoogleErrorBody) : {};
  } catch {
    return {};
  }
}

/** US-073-AC3 error mapping for the token endpoint. */
export function tokenErrorKind(status: number, body: GoogleErrorBody): SheetsErrorKind {
  const code = typeof body.error === 'string' ? body.error : '';
  if ((status === 400 || status === 401) && AUTH_GRANT_ERRORS.has(code)) return 'auth';
  if (status === 401) return 'auth';
  if (status === 429) return 'rate';
  if (status >= 500) return 'transient';
  return 'invalid';
}

/** US-073-AC3 error mapping for Sheets and Drive. */
export function apiErrorKind(status: number, body: GoogleErrorBody): SheetsErrorKind {
  const e = typeof body.error === 'object' && body.error !== null ? body.error : {};
  const reasons = [...(e.errors ?? []), ...(e.details ?? [])].map((r) => r.reason ?? '');
  if (status === 401) return 'auth';
  if (status === 429 || reasons.some((r) => RATE_REASONS.has(r))) return 'rate';
  // US-071-AC3: a spreadsheet that is gone or no longer accessible.
  if (status === 404 || status === 403) return 'not_found';
  if (status === 400 && /Unable to parse range/i.test(e.message ?? '')) return 'tab_missing';
  if (status >= 500) return 'transient';
  return 'invalid';
}

/** Google's own status and message only; never request headers or bodies. */
function describe(status: number, body: GoogleErrorBody): string {
  const e = body.error;
  const text =
    typeof e === 'string'
      ? `${e}${body.error_description ? `: ${body.error_description}` : ''}`
      : `${e?.status ?? ''} ${e?.message ?? ''}`.trim();
  return `Google ${status} ${text}`.slice(0, MAX_MESSAGE);
}

export class RealSheetsDriver implements SheetsDriver {
  constructor(
    readonly db: D1Database,
    readonly clock: Clock,
    readonly credentials: GoogleCredentials,
    readonly fetchImpl: typeof fetch,
  ) {}

  private async send(url: string, init: RequestInit): Promise<Response> {
    try {
      return await this.fetchImpl(url, init);
    } catch (err) {
      throw new SheetsError('transient', `network error: ${err instanceof Error ? err.name : 'unknown'}`);
    }
  }

  /** Exchanges the refresh token and caches the access token in kv. */
  private async exchange(): Promise<string> {
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: this.credentials.refreshToken,
      client_id: this.credentials.clientId,
      client_secret: this.credentials.clientSecret,
    });
    const res = await this.send(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() });
    const text = await res.text();
    const parsed = parseBody(text);
    if (!res.ok) throw new SheetsError(tokenErrorKind(res.status, parsed), this.scrub(describe(res.status, parsed)));
    const ok = parsed as { access_token?: unknown; expires_in?: unknown };
    if (typeof ok.access_token !== 'string' || typeof ok.expires_in !== 'number') throw new SheetsError('transient', 'Google token response without a token');
    const expiresAt = this.clock.now() + ok.expires_in * 1000;
    await this.db
      .prepare('INSERT INTO kv (key, value, expires_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, expires_at = excluded.expires_at')
      .bind(TOKEN_KEY, ok.access_token, expiresAt)
      .run();
    return ok.access_token;
  }

  private async accessToken(): Promise<string> {
    const row = await this.db.prepare('SELECT value, expires_at FROM kv WHERE key = ?').bind(TOKEN_KEY).first<{ value: string; expires_at: number | null }>();
    if (row && row.expires_at !== null && row.expires_at - TOKEN_MARGIN_MS > this.clock.now()) return row.value;
    return this.exchange();
  }

  /** Credentials never reach an error message, even if Google echoes them. */
  private scrub(text: string): string {
    let out = text;
    for (const v of [this.credentials.refreshToken, this.credentials.clientSecret]) if (v) out = out.split(v).join('[redacted]');
    return out;
  }

  /** One Google call with JSON in and out. A 401 drops the cached token and retries once. */
  private async api<T>(method: string, url: string, json?: unknown): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      const token = await this.accessToken();
      const res = await this.send(url, {
        method,
        headers: { Authorization: `Bearer ${token}`, ...(json === undefined ? {} : { 'Content-Type': 'application/json' }) },
        body: json === undefined ? undefined : JSON.stringify(json),
      });
      const text = await res.text();
      if (res.ok) return (text ? JSON.parse(text) : {}) as T;
      if (res.status === 401 && attempt === 0) {
        await this.db.prepare('DELETE FROM kv WHERE key = ?').bind(TOKEN_KEY).run();
        continue;
      }
      const body = parseBody(text);
      throw new SheetsError(apiErrorKind(res.status, body), this.scrub(describe(res.status, body)));
    }
  }

  async ensureFolder(name: string): Promise<{ folderId: string }> {
    const q = `mimeType = '${FOLDER_MIME}' and name = '${name.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}' and trashed = false`;
    const params = new URLSearchParams({ q, spaces: 'drive', fields: 'files(id)', pageSize: '1' });
    const found = await this.api<{ files?: { id: string }[] }>('GET', `${DRIVE}?${params}`);
    const first = found.files?.[0];
    if (first) return { folderId: first.id };
    const made = await this.api<{ id: string }>('POST', `${DRIVE}?fields=id`, { name, mimeType: FOLDER_MIME });
    return { folderId: made.id };
  }

  async createSpreadsheet(title: string, folderId: string): Promise<{ spreadsheetId: string; url: string }> {
    const made = await this.api<{ id: string }>('POST', `${DRIVE}?fields=id`, { name: title, mimeType: SHEET_MIME, parents: [folderId] });
    return { spreadsheetId: made.id, url: `https://docs.google.com/spreadsheets/d/${made.id}/edit` };
  }

  async renameSpreadsheet(spreadsheetId: string, title: string): Promise<void> {
    await this.api('PATCH', `${DRIVE}/${encodeURIComponent(spreadsheetId)}?fields=id`, { name: title });
  }

  private async tabList(spreadsheetId: string): Promise<TabRef[]> {
    const res = await this.api<{ sheets?: { properties?: { sheetId?: number; title?: string } }[] }>(
      'GET',
      `${SHEETS}/${encodeURIComponent(spreadsheetId)}?fields=${encodeURIComponent('sheets.properties(sheetId,title)')}`,
    );
    return (res.sheets ?? []).map((s) => ({ sheetId: s.properties?.sheetId ?? 0, title: s.properties?.title ?? '' }));
  }

  private async putValues(spreadsheetId: string, data: { range: string; values: string[][] }[]): Promise<void> {
    await this.api('POST', `${SHEETS}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`, {
      valueInputOption: 'RAW',
      data: data.map((d) => ({ range: d.range, majorDimension: 'ROWS', values: d.values })),
    });
  }

  async ensureTab(spreadsheetId: string, desiredTitle: string, header: string[]): Promise<TabRef> {
    const tabs = await this.tabList(spreadsheetId);
    const title = nextFreeTitle(desiredTitle, new Set(tabs.map((t) => t.title)));
    const res = await this.api<{ replies?: { addSheet?: { properties?: { sheetId?: number; title?: string } } }[] }>(
      'POST',
      `${SHEETS}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      { requests: [{ addSheet: { properties: { title, gridProperties: { frozenRowCount: 1 } } } }] },
    );
    const props = res.replies?.[0]?.addSheet?.properties;
    if (typeof props?.sheetId !== 'number') throw new SheetsError('transient', 'Google addSheet reply without a sheetId');
    const tab = { sheetId: props.sheetId, title: props.title ?? title };
    await this.putValues(spreadsheetId, rowRanges(tab.title, [{ rowNumber: 1, values: header }]));
    return tab;
  }

  async writeRows(spreadsheetId: string, tab: TabRef, rows: SheetRow[]): Promise<void> {
    if (rows.length === 0) return;
    await this.putValues(spreadsheetId, rowRanges(tab.title, rows));
  }

  async findTabTitle(spreadsheetId: string, sheetId: number): Promise<string | null> {
    return (await this.tabList(spreadsheetId)).find((t) => t.sheetId === sheetId)?.title ?? null;
  }

  async refreshToken(): Promise<void> {
    await this.exchange();
  }
}
