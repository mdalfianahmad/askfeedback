// The fake-Google dev surface (US-073-AC4): GET /__dev/sheets, POST /__dev/sheets/faults.
// It exists only when ENVIRONMENT=development AND GOOGLE_DRIVER=fake; anything else is 404.
import type { Context, Hono } from 'hono';
import type { AppEnv } from '../env.ts';
import { MESSAGES, fail } from '../errors.ts';
import { FAULT_ID, parseFault, readFault, writeFault } from './fake.ts';

const HEADER = 'X-Dev-Surface';

/** US-073-AC4: the dev surface exists only with ENVIRONMENT=development and GOOGLE_DRIVER=fake. */
export function devSurfaceEnabled(env: { ENVIRONMENT: string; GOOGLE_DRIVER: string }): boolean {
  return env.ENVIRONMENT === 'development' && env.GOOGLE_DRIVER === 'fake';
}

interface FakeRow {
  spreadsheet_id: string;
  sheet_id: number;
  title: string;
  cells_json: string;
  meta_json: string;
}

async function inspect(c: Context<AppEnv>): Promise<Response> {
  const rows = (await c.env.DB.prepare('SELECT * FROM fake_sheets WHERE spreadsheet_id <> ? ORDER BY spreadsheet_id, sheet_id').bind(FAULT_ID).all<FakeRow>()).results;
  const folders = rows.filter((r) => r.sheet_id === -2).map((r) => ({ id: r.spreadsheet_id, name: r.title }));
  const spreadsheets = rows
    .filter((r) => r.sheet_id === -1)
    .map((s) => {
      const meta = JSON.parse(s.meta_json) as { folderId: string; url: string };
      return {
        id: s.spreadsheet_id,
        title: s.title,
        folderId: meta.folderId,
        url: meta.url,
        tabs: rows
          .filter((t) => t.spreadsheet_id === s.spreadsheet_id && t.sheet_id >= 0)
          .map((t) => ({
            sheetId: t.sheet_id,
            title: t.title,
            frozenRows: (JSON.parse(t.meta_json) as { frozenRows?: number }).frozenRows ?? 0,
            rows: JSON.parse(t.cells_json) as Record<string, string[]>,
          })),
      };
    });
  return c.json({ fault: await readFault(c.env.DB), folders, spreadsheets });
}

async function setFault(c: Context<AppEnv>): Promise<Response> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    raw = undefined;
  }
  const fault = parseFault(raw);
  if (fault === undefined) return fail(c, 422, 'VALIDATION', MESSAGES.VALIDATION);
  await writeFault(c.env.DB, fault);
  return c.json({ fault });
}

export function registerDevSheetsRoutes(app: Hono<AppEnv>): void {
  app.use('/__dev/sheets', async (c, next) => {
    if (!devSurfaceEnabled(c.env)) return fail(c, 404, 'NOT_FOUND', MESSAGES.NOT_FOUND);
    await next();
    c.res.headers.set(HEADER, 'fake-google');
  });
  app.use('/__dev/sheets/*', async (c, next) => {
    if (!devSurfaceEnabled(c.env)) return fail(c, 404, 'NOT_FOUND', MESSAGES.NOT_FOUND);
    await next();
    c.res.headers.set(HEADER, 'fake-google');
  });
  app.get('/__dev/sheets', inspect);
  app.post('/__dev/sheets/faults', setFault);
}
