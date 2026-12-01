// US-091: the SC-15 schema in migrations/0001_init.sql. These tests write D1 directly because the
// database constraints themselves are under test.
import { env } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';

const db = env.DB;

const SC15: Record<string, string[]> = {
  workspace: ['id', 'key_hash', 'created_at', 'rotated_at'],
  items: [
    'id', 'kind', 'name', 'code', 'form_title', 'form_description', 'form_version', 'spreadsheet_id', 'spreadsheet_url',
    'spreadsheet_state', 'flush_lease_until', 'archived_at', 'deleted_at', 'created_at', 'updated_at',
  ],
  form_questions: ['id', 'item_id', 'position', 'text', 'type', 'required', 'options_json'],
  sittings: [
    'id', 'item_id', 'started_at', 'stopped_at', 'stop_reason', 'tab_title', 'sheet_id', 'name_snapshot',
    'questions_snapshot_json', 'form_version', 'next_row', 'submission_count',
  ],
  submissions: [
    'seq', 'submission_id', 'sitting_id', 'item_id', 'received_at', 'row_number', 'payload_json', 'hidden', 'sheet_status',
    'attempts', 'next_attempt_at', 'written_at', 'last_error',
  ],
  sheet_jobs: ['id', 'item_id', 'sitting_id', 'kind', 'status', 'attempts', 'next_attempt_at', 'last_error', 'created_at'],
  rate_counters: ['key', 'window_start', 'count'],
  google_state: ['id', 'state', 'last_error', 'last_success_at', 'last_failure_at', 'last_probe_at'],
  kv: ['key', 'value', 'expires_at'],
  fake_sheets: ['spreadsheet_id', 'sheet_id', 'title', 'cells_json', 'meta_json'],
};

const run = (sql: string, ...params: unknown[]) => db.prepare(sql).bind(...params).run();

const item = (id: string, code: string, kind = 'class') =>
  run(
    `INSERT INTO items (id, kind, name, code, form_version, spreadsheet_state, created_at, updated_at)
     VALUES (?, ?, ?, ?, 1, 'pending', 1, 1)`,
    id, kind, `Name ${id}`, code,
  );

const sitting = (id: string, itemId: string, stoppedAt: number | null) =>
  run(
    `INSERT INTO sittings (id, item_id, started_at, stopped_at, tab_title, name_snapshot, form_version, next_row, submission_count)
     VALUES (?, ?, 1, ?, '1 Dec 2026', 'n', 1, 2, 0)`,
    id, itemId, stoppedAt,
  );

const submission = (submissionId: string, sittingId: string, rowNumber: number) =>
  run(
    `INSERT INTO submissions (submission_id, sitting_id, item_id, received_at, row_number, payload_json, hidden, sheet_status, attempts)
     VALUES (?, ?, 'it_schema0000000000001', 1, ?, '{}', 0, 'pending', 0)`,
    submissionId, sittingId, rowNumber,
  );

describe('US-091 schema', () => {
  beforeAll(async () => {
    await item('it_schema0000000000001', 'AAAAAA');
    await item('it_schema0000000000002', 'BBBBBB');
    await item('it_schema0000000000005', 'DDDDDD', 'event');
  });

  it('US-091-AC1: every SC-15 table exists with exactly the SC-15 columns', async () => {
    for (const [table, columns] of Object.entries(SC15)) {
      const rows = (await db.prepare('SELECT name FROM pragma_table_info(?) ORDER BY cid').bind(table).all<{ name: string }>()).results;
      expect(rows.map((r) => r.name), table).toEqual(columns);
    }
  });

  it('US-091-AC1: workspace and google_state are single-row (CHECK id = 1)', async () => {
    await expect(run(`INSERT INTO workspace (id, key_hash, created_at) VALUES (2, 'h', 1)`)).rejects.toThrow(/CHECK/);
    await expect(run(`INSERT INTO google_state (id, state) VALUES (2, 'ok')`)).rejects.toThrow(/CHECK/);
    await run(`INSERT INTO workspace (id, key_hash, created_at) VALUES (1, 'h', 1)`);
    await expect(run(`INSERT INTO workspace (id, key_hash, created_at) VALUES (1, 'h2', 1)`)).rejects.toThrow(/UNIQUE|PRIMARY/);
    await run(`INSERT INTO google_state (id, state) VALUES (1, 'ok')`);
  });

  it('US-091-AC1: items.code is UNIQUE and items.kind is class or event', async () => {
    await expect(item('it_schema0000000000003', 'AAAAAA')).rejects.toThrow(/UNIQUE constraint failed: items\.code/);
    await expect(item('it_schema0000000000004', 'CCCCCC', 'meeting')).rejects.toThrow(/CHECK/);
    await item('it_schema0000000000006', 'EEEEEE', 'event');
  });

  it('US-091-AC1: enumerated columns reject values outside SC-15', async () => {
    await expect(run(`UPDATE items SET spreadsheet_state = 'lost' WHERE id = 'it_schema0000000000001'`)).rejects.toThrow(/CHECK/);
    await expect(
      run(`INSERT INTO sheet_jobs (id, item_id, kind, status, attempts, created_at) VALUES ('jb_x', 'it_schema0000000000001', 'delete_everything', 'pending', 0, 1)`),
    ).rejects.toThrow(/CHECK/);
    await expect(
      run(`INSERT INTO sheet_jobs (id, item_id, kind, status, attempts, created_at) VALUES ('jb_y', 'it_schema0000000000001', 'ensure_tab', 'failed', 0, 1)`),
    ).rejects.toThrow(/CHECK/);
  });

  it('US-091-AC1: submissions.seq is INTEGER PRIMARY KEY AUTOINCREMENT and submission_id is UNIQUE', async () => {
    const ddl = await db.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'submissions'`).first<{ sql: string }>();
    expect(ddl!.sql).toMatch(/seq\s+INTEGER\s+PRIMARY\s+KEY\s+AUTOINCREMENT/i);
    await sitting('st_schema0000000000009', 'it_schema0000000000001', 5);
    await submission('a'.repeat(32), 'st_schema0000000000009', 2);
    await expect(submission('a'.repeat(32), 'st_schema0000000000009', 3)).rejects.toThrow(/UNIQUE constraint failed: submissions\.submission_id/);
  });

  it('US-091-AC1: the partial unique index covers open sittings only', async () => {
    const idx = await db
      .prepare(`SELECT sql FROM sqlite_master WHERE type = 'index' AND tbl_name = 'sittings' AND sql LIKE '%UNIQUE%'`)
      .all<{ sql: string }>();
    expect(idx.results.some((r) => /\(\s*item_id\s*\)\s*WHERE\s+stopped_at\s+IS\s+NULL/i.test(r.sql))).toBe(true);
  });

  it('US-091-AC3: inserting a second open sitting for an item fails at the database', async () => {
    await sitting('st_schema0000000000001', 'it_schema0000000000002', 10);
    await sitting('st_schema0000000000002', 'it_schema0000000000002', 20);
    await sitting('st_schema0000000000003', 'it_schema0000000000002', null);
    await expect(sitting('st_schema0000000000004', 'it_schema0000000000002', null)).rejects.toThrow(/UNIQUE constraint failed: sittings\.item_id/);
    const open = await db.prepare(`SELECT COUNT(*) AS n FROM sittings WHERE item_id = 'it_schema0000000000002' AND stopped_at IS NULL`).first<{ n: number }>();
    expect(open!.n).toBe(1);
    // Another item may have its own open sitting.
    await sitting('st_schema0000000000005', 'it_schema0000000000005', null);
  });

  it('US-091-AC4: inserting a duplicate (sitting_id, row_number) fails at the database', async () => {
    await sitting('st_schema0000000000006', 'it_schema0000000000001', 30);
    await submission('b'.repeat(32), 'st_schema0000000000006', 2);
    await expect(submission('c'.repeat(32), 'st_schema0000000000006', 2)).rejects.toThrow(
      /UNIQUE constraint failed: submissions\.sitting_id, submissions\.row_number/,
    );
    // The same row number in another sitting is allowed.
    await submission('d'.repeat(32), 'st_schema0000000000009', 3);
  });
});
