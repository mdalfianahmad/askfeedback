// A stub `fetch` that answers like Google (OAuth token, Drive v3, Sheets v4) and records every
// request. No test calls Google (TESTING.md section 4). Shapes follow the Google discovery
// typings (@googleapis/sheets v4, @googleapis/drive v3); sources are cited in NOTES.md (S04).
import type { SheetsOp } from '../src/sheets/driver.ts';

export interface StubRequest {
  method: string;
  url: URL;
  headers: Headers;
  body: string;
  json: unknown;
}

interface StubTab {
  sheetId: number;
  title: string;
  frozenRowCount: number;
}

interface StubFile {
  id: string;
  name: string;
  mimeType: string;
  parents: string[];
  tabs: StubTab[];
}

export const FOLDER_MIME = 'application/vnd.google-apps.folder';
export const SHEET_MIME = 'application/vnd.google-apps.spreadsheet';

/** One canned failure: the first `times` requests matching `match` get this response. */
export interface CannedFailure {
  match: (req: StubRequest) => boolean;
  status: number;
  body: unknown;
  times?: number;
  /** Throw a network error instead of answering. */
  network?: boolean;
}

export class GoogleStub {
  readonly requests: StubRequest[] = [];
  readonly files = new Map<string, StubFile>();
  readonly failures: CannedFailure[] = [];
  accessToken = 'ya29.stub-access-token-0';
  tokenCalls = 0;
  private nextId = 1;

  readonly fetch: typeof fetch = async (input, init) => {
    const req = new Request(input as RequestInfo, init);
    const body = await req.text();
    let json: unknown = null;
    try {
      json = body ? JSON.parse(body) : null;
    } catch {
      json = null;
    }
    const r: StubRequest = { method: req.method, url: new URL(req.url), headers: req.headers, body, json };
    this.requests.push(r);
    const failure = this.failures.find((f) => (f.times ?? Infinity) > 0 && f.match(r));
    if (failure) {
      if (failure.times !== undefined) failure.times -= 1;
      if (failure.network) throw new TypeError('Network connection lost.');
      return Response.json(failure.body, { status: failure.status });
    }
    return this.answer(r);
  };

  fail(f: CannedFailure): void {
    this.failures.push(f);
  }

  /** Google-side requests only (no token exchange). */
  apiRequests(): StubRequest[] {
    return this.requests.filter((r) => r.url.host !== 'oauth2.googleapis.com');
  }

  private id(prefix: string): string {
    return `${prefix}${this.nextId++}`;
  }

  private answer(r: StubRequest): Response {
    const path = r.url.pathname;
    if (r.url.host === 'oauth2.googleapis.com' && path === '/token') {
      this.tokenCalls += 1;
      this.accessToken = `ya29.stub-access-token-${this.tokenCalls}`;
      return Response.json({ access_token: this.accessToken, expires_in: 3599, token_type: 'Bearer' });
    }
    if (r.headers.get('Authorization') !== `Bearer ${this.accessToken}`) {
      return Response.json({ error: { code: 401, message: 'Request had invalid authentication credentials.', status: 'UNAUTHENTICATED' } }, { status: 401 });
    }
    if (r.url.host === 'www.googleapis.com' && path === '/drive/v3/files' && r.method === 'GET') {
      const q = r.url.searchParams.get('q') ?? '';
      const name = /name = '((?:[^'\\]|\\.)*)'/.exec(q)?.[1]?.replace(/\\(.)/g, '$1');
      const files = [...this.files.values()].filter((f) => f.mimeType === FOLDER_MIME && f.name === name);
      return Response.json({ files: files.map((f) => ({ id: f.id })) });
    }
    if (r.url.host === 'www.googleapis.com' && path === '/drive/v3/files' && r.method === 'POST') {
      const b = r.json as { name: string; mimeType: string; parents?: string[] };
      const file: StubFile = {
        id: this.id(b.mimeType === FOLDER_MIME ? 'folder' : 'sheet'),
        name: b.name,
        mimeType: b.mimeType,
        parents: b.parents ?? [],
        tabs: b.mimeType === SHEET_MIME ? [{ sheetId: 0, title: 'Sheet1', frozenRowCount: 0 }] : [],
      };
      this.files.set(file.id, file);
      return Response.json({ id: file.id });
    }
    const drive = /^\/drive\/v3\/files\/([^/]+)$/.exec(path);
    if (r.url.host === 'www.googleapis.com' && drive && r.method === 'PATCH') {
      const file = this.files.get(decodeURIComponent(drive[1]!));
      if (!file) return notFound();
      file.name = (r.json as { name: string }).name;
      return Response.json({ id: file.id, name: file.name });
    }
    const sheet = /^\/v4\/spreadsheets\/([^/:]+)(:batchUpdate|\/values:batchUpdate)?$/.exec(path);
    if (r.url.host === 'sheets.googleapis.com' && sheet) {
      const file = this.files.get(decodeURIComponent(sheet[1]!));
      if (!file) return notFound();
      if (!sheet[2] && r.method === 'GET') {
        return Response.json({ sheets: file.tabs.map((t) => ({ properties: { sheetId: t.sheetId, title: t.title } })) });
      }
      if (sheet[2] === ':batchUpdate') {
        const reqs = (r.json as { requests: { addSheet?: { properties: { title: string; gridProperties?: { frozenRowCount?: number } } } }[] }).requests;
        const replies = reqs.map((q) => {
          const p = q.addSheet!.properties;
          if (file.tabs.some((t) => t.title === p.title)) throw new Error('stub: duplicate sheet');
          const tab = { sheetId: 1000 + file.tabs.length, title: p.title, frozenRowCount: p.gridProperties?.frozenRowCount ?? 0 };
          file.tabs.push(tab);
          return { addSheet: { properties: { sheetId: tab.sheetId, title: tab.title, gridProperties: { frozenRowCount: tab.frozenRowCount } } } };
        });
        return Response.json({ spreadsheetId: file.id, replies });
      }
      if (sheet[2] === '/values:batchUpdate') {
        const b = r.json as { data: { range: string }[] };
        for (const d of b.data) {
          const title = /^'((?:[^']|'')*)'!/.exec(d.range)?.[1]?.replace(/''/g, "'");
          if (!file.tabs.some((t) => t.title === title)) {
            return Response.json(
              { error: { code: 400, message: `Unable to parse range: ${d.range}`, status: 'INVALID_ARGUMENT' } },
              { status: 400 },
            );
          }
        }
        return Response.json({ spreadsheetId: file.id, totalUpdatedRows: b.data.length });
      }
    }
    return notFound();
  }
}

function notFound(): Response {
  return Response.json({ error: { code: 404, message: 'Requested entity was not found.', status: 'NOT_FOUND' } }, { status: 404 });
}

/** Mutations among the recorded requests, in the US-073-AC2 operation shape. Reads are dropped. */
export function opsFromRequests(requests: StubRequest[]): SheetsOp[] {
  const ops: SheetsOp[] = [];
  for (const r of requests) {
    const path = r.url.pathname;
    if (r.url.host === 'www.googleapis.com' && path === '/drive/v3/files' && r.method === 'POST') {
      const b = r.json as { name: string; mimeType: string; parents?: string[] };
      if (b.mimeType === FOLDER_MIME) ops.push({ method: 'createFolder', spreadsheet: null, range: null, values: [[b.name]] });
      else ops.push({ method: 'createSpreadsheet', spreadsheet: null, range: null, values: [[b.name, ...(b.parents ?? [])]] });
      continue;
    }
    const drive = /^\/drive\/v3\/files\/([^/]+)$/.exec(path);
    if (drive && r.method === 'PATCH') {
      ops.push({ method: 'renameSpreadsheet', spreadsheet: decodeURIComponent(drive[1]!), range: null, values: [[(r.json as { name: string }).name]] });
      continue;
    }
    const sheet = /^\/v4\/spreadsheets\/([^/:]+)(:batchUpdate|\/values:batchUpdate)$/.exec(path);
    if (sheet && sheet[2] === ':batchUpdate') {
      for (const q of (r.json as { requests: { addSheet: { properties: { title: string } } }[] }).requests) {
        ops.push({ method: 'addSheet', spreadsheet: decodeURIComponent(sheet[1]!), range: q.addSheet.properties.title, values: null });
      }
    } else if (sheet && sheet[2] === '/values:batchUpdate') {
      for (const d of (r.json as { data: { range: string; values: string[][] }[] }).data) {
        ops.push({ method: 'writeValues', spreadsheet: decodeURIComponent(sheet[1]!), range: d.range, values: d.values });
      }
    }
  }
  return ops;
}

/** Replaces ids by their order of first appearance (ID1, ID2, …) so two drivers' logs compare. */
export function normaliseOps(ops: SheetsOp[], ids: string[]): SheetsOp[] {
  const map = new Map<string, string>();
  const norm = (v: string) => {
    if (!ids.includes(v)) return v;
    if (!map.has(v)) map.set(v, `ID${map.size + 1}`);
    return map.get(v)!;
  };
  return ops.map((o) => ({
    method: o.method,
    spreadsheet: o.spreadsheet === null ? null : norm(o.spreadsheet),
    range: o.range,
    values: o.values === null ? null : o.values.map((row) => row.map(norm)),
  }));
}
