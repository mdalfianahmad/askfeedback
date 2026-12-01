// SC-15 sittings rows and their SC-9 `sitting` shape.
import type { FormQuestionData } from '@askfeedback/shared';

export interface SittingRow {
  id: string;
  item_id: string;
  started_at: number;
  stopped_at: number | null;
  stop_reason: 'host' | 'auto' | null;
  tab_title: string | null;
  questions_snapshot_json: string | null;
  submission_count: number;
}

export const SITTING_COLUMNS = 'id, item_id, started_at, stopped_at, stop_reason, tab_title, questions_snapshot_json, submission_count';

/** SC-9 `live.sitting` and the Start/Stop response body. */
export function sittingToApi(row: SittingRow) {
  return { id: row.id, startedAt: row.started_at, stoppedAt: row.stopped_at, stopReason: row.stop_reason, tabTitle: row.tab_title };
}

export const openSitting = (db: D1Database, itemId: string) =>
  db.prepare(`SELECT ${SITTING_COLUMNS} FROM sittings WHERE item_id = ? AND stopped_at IS NULL`).bind(itemId).first<SittingRow>();

/** The open sitting, else the most recent one, else null. */
export const currentSitting = (db: D1Database, itemId: string) =>
  db
    .prepare(`SELECT ${SITTING_COLUMNS} FROM sittings WHERE item_id = ? ORDER BY stopped_at IS NULL DESC, started_at DESC, id DESC LIMIT 1`)
    .bind(itemId)
    .first<SittingRow>();

/** The questions a sitting was started with (SC-8 column order); empty for classes. */
export const snapshotQuestions = (row: Pick<SittingRow, 'questions_snapshot_json'>): FormQuestionData[] =>
  row.questions_snapshot_json ? (JSON.parse(row.questions_snapshot_json) as FormQuestionData[]) : [];
