// US-091-AC2: the harness applies every migration to a fresh local D1 before each test file.
// Other files write rows (workspace, items, sittings); none of them may be visible here.
import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

describe('US-091 harness', () => {
  it('US-091-AC2: every migration is applied and every SC-15 table starts empty in this file', async () => {
    const applied = await env.DB.prepare('SELECT name FROM d1_migrations ORDER BY id').all<{ name: string }>();
    expect(applied.results.map((r) => r.name)).toEqual(env.TEST_MIGRATIONS.map((m) => m.name));
    expect(applied.results[0]!.name).toBe('0001_init.sql');
    for (const table of ['workspace', 'items', 'form_questions', 'sittings', 'submissions', 'sheet_jobs', 'rate_counters', 'google_state', 'kv', 'fake_sheets']) {
      const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>();
      expect(row!.n, table).toBe(0);
    }
  });
});
