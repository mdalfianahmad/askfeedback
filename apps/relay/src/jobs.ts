// Sheet jobs queued by the relay and run by the Google worker (S4).
import { sheetHeader } from '@askfeedback/shared';
import type { ItemKind } from '@askfeedback/shared';
import { snapshotQuestions } from './sittings.ts';

/**
 * US-020-AC2: the SC-8 header an `ensure_tab` job carries. SC-15 gives `sheet_jobs` no payload
 * column, so the job carries its header by reference: its sitting's question snapshot, which is
 * frozen at Start (US-047-AC3). Null when the id is not an ensure_tab job.
 */
export async function ensureTabHeader(db: D1Database, jobId: string): Promise<string[] | null> {
  const row = await db
    .prepare(
      `SELECT i.kind, s.questions_snapshot_json FROM sheet_jobs j
       JOIN sittings s ON s.id = j.sitting_id JOIN items i ON i.id = j.item_id
       WHERE j.id = ? AND j.kind = 'ensure_tab'`,
    )
    .bind(jobId)
    .first<{ kind: ItemKind; questions_snapshot_json: string | null }>();
  return row ? sheetHeader(row.kind, snapshotQuestions(row)) : null;
}
