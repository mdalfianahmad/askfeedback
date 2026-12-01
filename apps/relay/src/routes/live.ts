// GET /api/items/:id/live (SC-9, US-027, US-028, US-048, US-049) and POST …/questions/:qid/hide (US-030).
import type { Context } from 'hono';
import type { AppEnv } from '../env.ts';
import { fail } from '../errors.ts';
import { validationError } from '../body.ts';
import { currentSitting, openSitting, sittingToApi } from '../sittings.ts';
import { clockFrom } from '../clock.ts';
import { PURGED_PREFIX } from '../sheets/housekeeping.ts';
import { GOOGLE_ROW_SQL, OLDEST_PENDING_SQL, googleStatus } from '../sheets/state.ts';
import type { GoogleRow } from '../sheets/state.ts';
import type { HostRoute } from './types.ts';

interface PurgedFigures {
  lastAny: number | null;
  lastVisible: number | null;
  visible: number;
}

function purgedFigures(row: { value: string } | undefined): PurgedFigures {
  if (!row) return { lastAny: null, lastVisible: null, visible: 0 };
  const v = JSON.parse(row.value) as Partial<PurgedFigures>;
  return { lastAny: v.lastAny ?? null, lastVisible: v.lastVisible ?? null, visible: v.visible ?? 0 };
}

const latest = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.max(a, b));

const notFound = (c: Context) => fail(c, 404, 'NOT_FOUND', 'That class or event was not found.');
const AFTER = /^\d{1,15}$/;

/**
 * Class: the sitting's non-hidden questions after the cursor, plus every hidden id. Event: counts
 * and times only; no answer content leaves the relay here (US-049-AC2).
 */
async function liveFeed(c: Context<AppEnv>): Promise<Response> {
  const db = c.env.DB;
  const itemId = c.req.param('id')!;
  const afterRaw = c.req.query('after');
  if (afterRaw !== undefined && !AFTER.test(afterRaw)) return validationError(c, 'after');
  const after = afterRaw === undefined ? 0 : Number(afterRaw);

  const item = await db.prepare('SELECT id, kind FROM items WHERE id = ? AND deleted_at IS NULL').bind(itemId).first<{ id: string; kind: 'class' | 'event' }>();
  if (!item) return notFound(c);
  const [open, sitting] = [await openSitting(db, itemId), await currentSitting(db, itemId)];
  const sid = sitting?.id ?? '';

  const [stats, questions, hidden, pending, google, oldest, purged] = await db.batch([
    db
      .prepare(
        `SELECT COALESCE(SUM(hidden = 0), 0) AS visible, MAX(CASE WHEN hidden = 0 THEN received_at END) AS last_visible,
                MAX(received_at) AS last_any FROM submissions WHERE sitting_id = ?`,
      )
      .bind(sid),
    db
      .prepare(
        item.kind === 'class'
          ? `SELECT submission_id, seq, payload_json, received_at FROM submissions WHERE sitting_id = ? AND hidden = 0 AND seq > ? ORDER BY seq`
          : `SELECT submission_id, seq, payload_json, received_at FROM submissions WHERE 0 AND sitting_id = ? AND seq > ?`,
      )
      .bind(sid, after),
    db.prepare(`SELECT submission_id FROM submissions WHERE sitting_id = ? AND hidden = 1 AND ${item.kind === 'class' ? '1' : '0'} ORDER BY seq`).bind(sid),
    db
      .prepare(
        `SELECT (SELECT COUNT(*) FROM submissions WHERE item_id = ?1 AND sheet_status = 'pending')
              + (SELECT COUNT(*) FROM sheet_jobs WHERE item_id = ?1 AND status = 'pending') AS n`,
      )
      .bind(itemId),
    db.prepare(GOOGLE_ROW_SQL),
    db.prepare(OLDEST_PENDING_SQL),
    // US-089: what the purge removed from this sitting still counts.
    db.prepare('SELECT value FROM kv WHERE key = ?').bind(`${PURGED_PREFIX}${sid}`),
  ]);
  const stat = stats!.results[0] as { visible: number; last_visible: number | null; last_any: number | null };
  const gone = purgedFigures(purged!.results[0] as { value: string } | undefined);
  const rows = questions!.results as { submission_id: string; seq: number; payload_json: string; received_at: number }[];

  return c.json({
    open: open !== null,
    sitting: sitting ? sittingToApi(sitting) : null,
    // US-028-AC1: class counts visible questions; US-048-AC1: event counts every response (from the
    // sitting counter, which survives the SC-14 purge).
    count: sitting === null ? 0 : item.kind === 'class' ? stat.visible + gone.visible : sitting.submission_count,
    lastAt: item.kind === 'class' ? latest(stat.last_visible, gone.lastVisible) : latest(stat.last_any, gone.lastAny),
    questions: rows.map((r) => ({ id: r.submission_id, seq: r.seq, text: (JSON.parse(r.payload_json) as { text: string }).text, receivedAt: r.received_at })),
    hiddenIds: (hidden!.results as { submission_id: string }[]).map((r) => r.submission_id),
    cursor: rows.length > 0 ? rows[rows.length - 1]!.seq : after,
    pendingWrites: (pending!.results[0] as { n: number }).n,
    google: googleStatus(c.env, (google!.results[0] as GoogleRow | undefined) ?? null, (oldest!.results[0] as { t: number | null }).t, clockFrom(c.env).now()),
  });
}

/** Hides a class question of this item. Event responses have no bubbles and cannot be hidden. */
async function hideQuestion(c: Context<AppEnv>): Promise<Response> {
  const res = await c.env.DB.prepare(
    `UPDATE submissions SET hidden = 1
     WHERE submission_id = ? AND item_id = ?
       AND EXISTS (SELECT 1 FROM items i WHERE i.id = submissions.item_id AND i.kind = 'class' AND i.deleted_at IS NULL)`,
  )
    .bind(c.req.param('qid')!, c.req.param('id')!)
    .run();
  if (res.meta.changes !== 1) return fail(c, 404, 'NOT_FOUND', 'That question was not found.');
  return c.json({ id: c.req.param('qid')!, hidden: true });
}

export const liveRoutes: HostRoute[] = [
  { method: 'GET', path: '/api/items/:id/live', handler: liveFeed },
  { method: 'POST', path: '/api/items/:id/questions/:qid/hide', handler: hideQuestion },
];
