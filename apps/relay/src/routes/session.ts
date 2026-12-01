// Area C: POST /api/items/:id/session/start and /stop.
import { formStartProblem, formatDate, tabTitle } from '@askfeedback/shared';
import type { FormQuestionData, ItemKind } from '@askfeedback/shared';
import type { Context } from 'hono';
import { runBatch } from '../batch.ts';
import { clockFrom } from '../clock.ts';
import type { AppEnv } from '../env.ts';
import { fail } from '../errors.ts';
import { newId } from '../ids.ts';
import { SITTING_COLUMNS, currentSitting, openSitting, sittingToApi } from '../sittings.ts';
import type { SittingRow } from '../sittings.ts';
import type { HostRoute } from './types.ts';

/** A start that keeps losing to concurrent sitting writes gives up after this many rounds (500). */
const START_ROUNDS = 8;

interface StartItem {
  id: string;
  kind: ItemKind;
  name: string;
  archived_at: number | null;
  form_version: number;
}

const notFound = (c: Context) => fail(c, 404, 'NOT_FOUND', 'That class or event was not found.');
const sittingResponse = (c: Context, row: SittingRow | null) => c.json({ sitting: row ? sittingToApi(row) : null });

const loadItem = (db: D1Database, id: string) =>
  db.prepare('SELECT id, kind, name, archived_at, form_version FROM items WHERE id = ? AND deleted_at IS NULL').bind(id).first<StartItem>();

async function loadQuestions(db: D1Database, itemId: string): Promise<FormQuestionData[]> {
  const rows = await db
    .prepare('SELECT id, text, type, required, options_json FROM form_questions WHERE item_id = ? ORDER BY position')
    .bind(itemId)
    .all<{ id: string; text: string; type: FormQuestionData['type']; required: number; options_json: string }>();
  return rows.results.map((q) => ({ id: q.id, text: q.text, type: q.type, required: q.required === 1, options: JSON.parse(q.options_json) as string[] }));
}

/**
 * POST start (US-020, US-021, US-023, US-025). One open sitting per item is enforced by the
 * partial unique index `sittings_one_open`: a losing concurrent insert fails there and this
 * request returns the winner's sitting. The sitting and its ensure_tab job go in one batch.
 */
async function startSession(c: Context<AppEnv>): Promise<Response> {
  const db = c.env.DB;
  const id = c.req.param('id')!;
  const now = clockFrom(c.env).now();
  for (let round = 0; round < START_ROUNDS; round++) {
    const item = await loadItem(db, id);
    if (!item) return notFound(c);
    const open = await openSitting(db, id);
    if (open) return sittingResponse(c, open);
    if (item.archived_at !== null) return fail(c, 409, 'ITEM_ARCHIVED', 'Unarchive this item before starting a session.');

    let snapshot: string | null = null;
    if (item.kind === 'event') {
      const questions = await loadQuestions(db, id);
      if (questions.length === 0) return fail(c, 422, 'FORM_EMPTY', 'Add at least one question before starting.');
      const problem = formStartProblem(questions);
      if (problem) return fail(c, 422, 'FORM_INVALID', 'Fix the highlighted question before starting.', problem);
      snapshot = JSON.stringify(questions);
    }

    // SC-4: the nth sitting of this item on today's SGT date.
    const starts = await db.prepare('SELECT started_at FROM sittings WHERE item_id = ?').bind(id).all<{ started_at: number }>();
    const date = formatDate(now);
    const title = tabTitle(date, starts.results.filter((s) => formatDate(s.started_at) === date).length + 1);
    const sittingId = newId('st');

    let results: D1Result[];
    try {
      results = await runBatch(c.env, [
        // Lands only if no sitting was added since the count above and the form is the one snapshotted.
        db
          .prepare(
            `INSERT INTO sittings (id, item_id, started_at, stopped_at, stop_reason, tab_title, sheet_id, name_snapshot,
                                   questions_snapshot_json, form_version, next_row, submission_count)
             SELECT ?, ?, ?, NULL, NULL, ?, NULL, ?, ?, ?, 2, 0
             WHERE (SELECT COUNT(*) FROM sittings WHERE item_id = ?) = ?
               AND EXISTS (SELECT 1 FROM items WHERE id = ? AND deleted_at IS NULL AND archived_at IS NULL AND form_version = ?)`,
          )
          .bind(sittingId, id, now, title, item.name, snapshot, item.kind === 'event' ? item.form_version : null, id, starts.results.length, id, item.form_version),
        db
          .prepare(
            `INSERT INTO sheet_jobs (id, item_id, sitting_id, kind, status, attempts, next_attempt_at, created_at)
             SELECT ?, ?, ?, 'ensure_tab', 'pending', 0, ?, ? WHERE EXISTS (SELECT 1 FROM sittings WHERE id = ?)`,
          )
          .bind(newId('jb'), id, sittingId, now, now, sittingId),
      ]);
    } catch (err) {
      // Another start won the one-open-sitting index: loop and return its sitting.
      if (err instanceof Error && /UNIQUE constraint failed: sittings\.item_id/.test(err.message)) continue;
      throw err;
    }
    if (results[0]!.meta.changes === 1) {
      const row = await db.prepare(`SELECT ${SITTING_COLUMNS} FROM sittings WHERE id = ?`).bind(sittingId).first<SittingRow>();
      return sittingResponse(c, row);
    }
  }
  throw new Error('session start kept losing to concurrent writes');
}

/** POST stop (US-022): closes the open sitting; 200 also when nothing is open. */
async function stopSession(c: Context<AppEnv>): Promise<Response> {
  const db = c.env.DB;
  const id = c.req.param('id')!;
  const now = clockFrom(c.env).now();
  if (!(await loadItem(db, id))) return notFound(c);
  // MAX keeps stopped_at >= started_at when laptop clocks disagree (US-023-AC2).
  await db
    .prepare(`UPDATE sittings SET stopped_at = MAX(?, started_at), stop_reason = 'host' WHERE item_id = ? AND stopped_at IS NULL`)
    .bind(now, id)
    .run();
  return sittingResponse(c, await currentSitting(db, id));
}

export const sessionRoutes: HostRoute[] = [
  { method: 'POST', path: '/api/items/:id/session/start', handler: startSession },
  { method: 'POST', path: '/api/items/:id/session/stop', handler: stopSession },
];
