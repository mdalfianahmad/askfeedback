// US-073-AC3 the real Google driver against a stub fetch; US-066-AC4/AC5 and US-076-AC1 (real half).
import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { SheetsError } from '../src/sheets/driver.ts';
import type { SheetsErrorKind } from '../src/sheets/driver.ts';
import { RealSheetsDriver } from '../src/sheets/real.ts';
import { GoogleStub, SHEET_MIME } from './google-stub.ts';
import type { StubRequest } from './google-stub.ts';
import { fixedClock, resetTables } from './helpers.ts';

const db = env.DB;
// Test values only; none of these is a real credential.
const CREDS = { clientId: 'test-client-id.apps.example', clientSecret: 'test-client-secret-value', refreshToken: '1//test-refresh-token-value' };
const HEADER = ['Date', 'Time', 'Class name', 'Question'];

let stub: GoogleStub;
let clock: ReturnType<typeof fixedClock>;
let driver: RealSheetsDriver;

beforeEach(async () => {
  await resetTables(db, ['kv']);
  stub = new GoogleStub();
  clock = fixedClock();
  driver = new RealSheetsDriver(db, clock, CREDS, stub.fetch);
});

async function newSheet(): Promise<string> {
  const { folderId } = await driver.ensureFolder('Ask & Feedback');
  return (await driver.createSpreadsheet('Contracts 101, Tuesday evening', folderId)).spreadsheetId;
}

async function kindOf(p: Promise<unknown>): Promise<SheetsErrorKind | 'no error'> {
  try {
    await p;
    return 'no error';
  } catch (err) {
    if (err instanceof SheetsError) return err.kind;
    throw err;
  }
}

const isToken = (r: StubRequest) => r.url.host === 'oauth2.googleapis.com';
const isValues = (r: StubRequest) => r.url.pathname.endsWith('/values:batchUpdate');

describe('US-073-AC3 OAuth and request shape', () => {
  it('US-073-AC3: exchanges the refresh token with POST https://oauth2.googleapis.com/token, grant_type=refresh_token, then sends a Bearer header on Google calls', async () => {
    await driver.ensureFolder('Ask & Feedback');
    const token = stub.requests[0]!;
    expect(token.method).toBe('POST');
    expect(token.url.href).toBe('https://oauth2.googleapis.com/token');
    expect(token.headers.get('Content-Type')).toBe('application/x-www-form-urlencoded');
    const form = new URLSearchParams(token.body);
    expect(Object.fromEntries(form)).toEqual({
      grant_type: 'refresh_token',
      refresh_token: CREDS.refreshToken,
      client_id: CREDS.clientId,
      client_secret: CREDS.clientSecret,
    });
    const api = stub.apiRequests();
    expect(api.length).toBeGreaterThan(0);
    for (const r of api) expect(r.headers.get('Authorization')).toBe('Bearer ya29.stub-access-token-1');
  });

  it('US-073-AC3: the access token is cached in kv and reused until it expires, then exchanged again', async () => {
    await newSheet();
    await driver.renameSpreadsheet('sheet2', 'Renamed');
    expect(stub.tokenCalls).toBe(1);
    const cached = await db.prepare("SELECT expires_at FROM kv WHERE key = 'google.access_token'").first<{ expires_at: number }>();
    expect(cached!.expires_at).toBe(clock.now() + 3599 * 1000);
    clock.advance(3599 * 1000);
    await driver.renameSpreadsheet('sheet2', 'Renamed again');
    expect(stub.tokenCalls).toBe(2);
  });

  it('US-073-AC3: refreshToken() always exchanges, even with a valid cached token', async () => {
    await driver.ensureFolder('Ask & Feedback');
    await driver.refreshToken();
    expect(stub.tokenCalls).toBe(2);
  });

  it('US-073-AC3: a 401 from Google with a cached token drops it, exchanges once and retries once', async () => {
    const id = await newSheet();
    stub.accessToken = 'ya29.rotated-by-google'; // the cached token no longer works
    await driver.renameSpreadsheet(id, 'Renamed');
    expect(stub.tokenCalls).toBe(2);
    expect(stub.files.get(id)!.name).toBe('Renamed');
  });

  it('US-073-AC3: writes go to values:batchUpdate with valueInputOption=RAW and fixed row ranges', async () => {
    const id = await newSheet();
    const tab = await driver.ensureTab(id, '1 Dec 2026', HEADER);
    await driver.writeRows(id, tab, [
      { rowNumber: 2, values: ['1 Dec 2026', '7:48:05 pm', 'Contracts 101, Tuesday evening', 'A?'] },
      { rowNumber: 3, values: ['1 Dec 2026', '7:49:00 pm', 'Contracts 101, Tuesday evening', 'B?'] },
      { rowNumber: 7, values: ['1 Dec 2026', '7:50:00 pm', 'Contracts 101, Tuesday evening', 'C?'] },
    ]);
    const write = stub.requests.filter(isValues).at(-1)!;
    expect(write.method).toBe('POST');
    expect(write.url.href).toBe(`https://sheets.googleapis.com/v4/spreadsheets/${id}/values:batchUpdate`);
    expect(write.json).toEqual({
      valueInputOption: 'RAW',
      data: [
        { range: "'1 Dec 2026'!A2:D3", majorDimension: 'ROWS', values: [['1 Dec 2026', '7:48:05 pm', 'Contracts 101, Tuesday evening', 'A?'], ['1 Dec 2026', '7:49:00 pm', 'Contracts 101, Tuesday evening', 'B?']] },
        { range: "'1 Dec 2026'!A7:D7", majorDimension: 'ROWS', values: [['1 Dec 2026', '7:50:00 pm', 'Contracts 101, Tuesday evening', 'C?']] },
      ],
    });
    expect(stub.requests.some((r) => r.url.pathname.includes(':append'))).toBe(false);
  });

  it('US-073-AC3: creates the spreadsheet in the folder through Drive and reports its URL; the folder is reused by name', async () => {
    const { folderId } = await driver.ensureFolder('Ask & Feedback');
    const again = await driver.ensureFolder('Ask & Feedback');
    expect(again.folderId).toBe(folderId);
    const made = await driver.createSpreadsheet("Ann's class", folderId);
    expect(stub.files.get(made.spreadsheetId)).toMatchObject({ name: "Ann's class", mimeType: SHEET_MIME, parents: [folderId] });
    expect(made.url).toBe(`https://docs.google.com/spreadsheets/d/${made.spreadsheetId}/edit`);
  });

  it('US-073-AC3: findTabTitle reads the title by sheetId, null when the tab is gone', async () => {
    const id = await newSheet();
    const tab = await driver.ensureTab(id, '1 Dec 2026', HEADER);
    stub.files.get(id)!.tabs.find((t) => t.sheetId === tab.sheetId)!.title = 'Renamed by hand';
    expect(await driver.findTabTitle(id, tab.sheetId)).toBe('Renamed by hand');
    stub.files.get(id)!.tabs = stub.files.get(id)!.tabs.filter((t) => t.sheetId !== tab.sheetId);
    expect(await driver.findTabTitle(id, tab.sheetId)).toBeNull();
  });
});

describe('US-073-AC3 error mapping', () => {
  const tokenFails = (status: number, body: unknown) => stub.fail({ match: isToken, status, body });
  const apiFails = (status: number, body: unknown, network = false) => stub.fail({ match: (r) => !isToken(r), status, body, network });

  it('US-073-AC3: 400 invalid_grant from the token endpoint is auth', async () => {
    tokenFails(400, { error: 'invalid_grant', error_description: 'Token has been expired or revoked.' });
    expect(await kindOf(driver.refreshToken())).toBe('auth');
  });

  it('US-073-AC3: 401 invalid_grant from the token endpoint is auth', async () => {
    tokenFails(401, { error: 'invalid_grant', error_description: 'Bad Request' });
    expect(await kindOf(driver.ensureFolder('Ask & Feedback'))).toBe('auth');
  });

  it('US-073-AC3: 401 from Google after a fresh token is auth', async () => {
    apiFails(401, { error: { code: 401, message: 'Request had invalid authentication credentials.', status: 'UNAUTHENTICATED' } });
    expect(await kindOf(driver.ensureFolder('Ask & Feedback'))).toBe('auth');
  });

  it('US-073-AC3: 429 is rate (token endpoint and Google)', async () => {
    apiFails(429, { error: { code: 429, message: 'Quota exceeded', status: 'RESOURCE_EXHAUSTED' } });
    expect(await kindOf(driver.ensureFolder('Ask & Feedback'))).toBe('rate');
    stub.failures.length = 0;
    await resetTables(db, ['kv']);
    tokenFails(429, { error: 'rate_limit_exceeded' });
    expect(await kindOf(driver.refreshToken())).toBe('rate');
  });

  it('US-073-AC3: 403 with a rate-limit reason is rate', async () => {
    apiFails(403, { error: { code: 403, message: 'Rate Limit Exceeded', errors: [{ reason: 'userRateLimitExceeded' }] } });
    expect(await kindOf(driver.ensureFolder('Ask & Feedback'))).toBe('rate');
  });

  it('US-073-AC3: 404 is not_found', async () => {
    expect(await kindOf(driver.renameSpreadsheet('no-such-file', 'x'))).toBe('not_found');
    expect(await kindOf(driver.findTabTitle('no-such-file', 0))).toBe('not_found');
  });

  it('US-073-AC3: 400 "Unable to parse range" is tab_missing', async () => {
    const id = await newSheet();
    expect(await kindOf(driver.writeRows(id, { sheetId: 5, title: 'Gone' }, [{ rowNumber: 2, values: ['a'] }]))).toBe('tab_missing');
  });

  it('US-073-AC3: any other 400 is invalid', async () => {
    apiFails(400, { error: { code: 400, message: 'Invalid requests[0].addSheet: bad', status: 'INVALID_ARGUMENT' } });
    expect(await kindOf(driver.ensureFolder('Ask & Feedback'))).toBe('invalid');
  });

  it.each([500, 502, 503])('US-073-AC3: %i is transient', async (status) => {
    apiFails(status, { error: { code: status, message: 'Backend Error', status: 'UNAVAILABLE' } });
    expect(await kindOf(driver.ensureFolder('Ask & Feedback'))).toBe('transient');
  });

  it('US-073-AC3: 5xx from the token endpoint is transient', async () => {
    tokenFails(503, { error: 'temporarily_unavailable' });
    expect(await kindOf(driver.refreshToken())).toBe('transient');
  });

  it('US-073-AC3: a network error is transient', async () => {
    apiFails(0, null, true);
    expect(await kindOf(driver.ensureFolder('Ask & Feedback'))).toBe('transient');
  });

  it('US-073-AC3: error messages carry Google status and message, never the credentials or the token', async () => {
    tokenFails(400, { error: 'invalid_grant', error_description: `bad token ${CREDS.refreshToken}` });
    try {
      await driver.refreshToken();
      expect.unreachable();
    } catch (err) {
      const msg = (err as Error).message;
      expect(msg).toContain('invalid_grant');
      for (const secret of [CREDS.refreshToken, CREDS.clientSecret]) expect(msg).not.toContain(secret);
    }
  });
});

describe('US-066 and US-076, real driver half', () => {
  it('US-066-AC4: real: a taken title gives the next free "(n)"', async () => {
    const id = await newSheet();
    expect((await driver.ensureTab(id, '1 Dec 2026', HEADER)).title).toBe('1 Dec 2026');
    expect((await driver.ensureTab(id, '1 Dec 2026', HEADER)).title).toBe('1 Dec 2026 (2)');
    expect((await driver.ensureTab(id, '1 Dec 2026', HEADER)).title).toBe('1 Dec 2026 (3)');
    expect((await driver.ensureTab(id, '1 Dec 2026 (2)', HEADER)).title).toBe('1 Dec 2026 (4)');
    expect(stub.files.get(id)!.tabs.map((t) => t.title)).toEqual(['Sheet1', '1 Dec 2026', '1 Dec 2026 (2)', '1 Dec 2026 (3)', '1 Dec 2026 (4)']);
  });

  it('US-066-AC5: real: the tab is added with row 1 frozen and the header written RAW to row 1', async () => {
    const id = await newSheet();
    const tab = await driver.ensureTab(id, '1 Dec 2026', HEADER);
    const add = stub.requests.find((r) => r.url.pathname.endsWith(':batchUpdate') && !isValues(r))!;
    expect(add.json).toEqual({ requests: [{ addSheet: { properties: { title: '1 Dec 2026', gridProperties: { frozenRowCount: 1 } } } }] });
    expect(stub.files.get(id)!.tabs.find((t) => t.sheetId === tab.sheetId)!.frozenRowCount).toBe(1);
    const header = stub.requests.filter(isValues).at(-1)!;
    expect(header.json).toEqual({ valueInputOption: 'RAW', data: [{ range: "'1 Dec 2026'!A1:D1", majorDimension: 'ROWS', values: [HEADER] }] });
  });

  it('US-076-AC1: real: formula text is sent unchanged with valueInputOption=RAW', async () => {
    const id = await newSheet();
    const tab = await driver.ensureTab(id, '1 Dec 2026', HEADER);
    const evil = '=IMPORTXML("http://x","//a")';
    await driver.writeRows(id, tab, [{ rowNumber: 2, values: ['1 Dec 2026', '7:48:05 pm', 'Contracts 101, Tuesday evening', evil] }]);
    const write = stub.requests.filter(isValues).at(-1)!;
    expect((write.json as { valueInputOption: string }).valueInputOption).toBe('RAW');
    expect(write.body).toContain(JSON.stringify(evil));
    expect((write.json as { data: { values: string[][] }[] }).data[0]!.values[0]![3]).toBe(evil);
  });
});
