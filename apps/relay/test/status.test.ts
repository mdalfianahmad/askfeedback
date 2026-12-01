// GET /api/status (SC-9): publicBaseUrl, google from google_state, pendingWrites, serverTime.
import { env } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';
import { KEY_NORMALISED, TEST_NOW } from '../../../fixtures/index.ts';
import { workspaceFixture } from '../../../fixtures/seed.ts';
import type { SeedFixture } from '../../../fixtures/seed.ts';
import { host, json, seedAsOwner } from './helpers.ts';

const queue: SeedFixture = {
  name: 'queue',
  statements: [
    {
      sql: `INSERT INTO items (id, kind, name, code, form_version, spreadsheet_state, created_at, updated_at)
            VALUES ('it_aaaaaaaaaaaaaaaaaaa1', 'class', 'Contracts 101, Tuesday evening', 'MN4K7Q', 1, 'pending', 1, 1)`,
      params: [],
    },
    {
      sql: `INSERT INTO sittings (id, item_id, started_at, tab_title, name_snapshot, form_version, next_row, submission_count)
            VALUES ('st_aaaaaaaaaaaaaaaaaaa1', 'it_aaaaaaaaaaaaaaaaaaa1', 1, '1 Dec 2026', 'Contracts 101, Tuesday evening', 1, 4, 2)`,
      params: [],
    },
    ...['a', 'b', 'c'].map((ch, i) => ({
      sql: `INSERT INTO submissions (submission_id, sitting_id, item_id, received_at, row_number, payload_json, sheet_status)
            VALUES (?, 'st_aaaaaaaaaaaaaaaaaaa1', 'it_aaaaaaaaaaaaaaaaaaa1', 1, ?, '{}', ?)`,
      params: [ch.repeat(32), i + 2, i === 2 ? 'written' : 'pending'],
    })),
    {
      sql: `INSERT INTO sheet_jobs (id, item_id, kind, status, attempts, created_at)
            VALUES ('jb_aaaaaaaaaaaaaaaaaaa1', 'it_aaaaaaaaaaaaaaaaaaa1', 'create_spreadsheet', 'pending', 0, 1),
                   ('jb_aaaaaaaaaaaaaaaaaaa2', 'it_aaaaaaaaaaaaaaaaaaa1', 'rename_spreadsheet', 'done', 1, 1)`,
      params: [],
    },
    {
      // S4: the row holds ok/needs_reconnect; "degraded" is derived (US-070-AC4): a failure after
      // the last success, with rows pending more than 60 s.
      sql: `INSERT INTO google_state (id, state, last_error, last_success_at, last_failure_at) VALUES (1, 'ok', 'rate limited', 1700, 1800)`,
      params: [],
    },
  ],
};

describe('GET /api/status', () => {
  beforeAll(async () => {
    await seedAsOwner(db(), workspaceFixture());
    await seedAsOwner(db(), queue);
  });

  it('reports publicBaseUrl, serverTime from the Clock, and pendingWrites = pending submissions + pending jobs', async () => {
    const res = await host(KEY_NORMALISED).get('/api/status');
    expect(res.status).toBe(200);
    expect(await json(res)).toEqual({
      publicBaseUrl: 'http://localhost:8787',
      google: { state: 'fake', lastError: 'rate limited', lastSuccessAt: 1700 },
      pendingWrites: 3,
      serverTime: TEST_NOW,
    });
  });

  it('with the real driver, google comes from google_state', async () => {
    const vars = { GOOGLE_DRIVER: 'real', GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret', GOOGLE_REFRESH_TOKEN: 'token' };
    const res = await host(KEY_NORMALISED, { vars }).get('/api/status');
    expect((await json<{ google: unknown }>(res)).google).toEqual({ state: 'degraded', lastError: 'rate limited', lastSuccessAt: 1700 });
  });
});

function db(): D1Database {
  return env.DB;
}
