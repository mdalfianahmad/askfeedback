// Area L public routes (no key): GET /api/public/items/:code and POST …/submissions.
import { checkAnswers, classSubmissionBody, cleanText, eventSubmissionBody, lengthProblem } from '@askfeedback/shared';
import type { ItemKind } from '@askfeedback/shared';
import type { Context, Hono } from 'hono';
import { runBatch } from '../batch.ts';
import { parseBody, validationError } from '../body.ts';
import { clockFrom } from '../clock.ts';
import { addressHash, sha256Hex } from '../crypto.ts';
import type { AppEnv } from '../env.ts';
import { MESSAGES, fail } from '../errors.ts';
import { loadQuestions } from '../forms.ts';
import { peekRateLimit, takeRateLimit } from '../rate-limit.ts';
import { scheduleFlush } from '../sheets/schedule.ts';
import { openSitting, snapshotQuestions } from '../sittings.ts';

/** SC-13 limits. */
const WINDOW_MS = 60_000;
const DEVICE_LIMIT: Record<ItemKind, number> = { class: 5, event: 3 };
const ADDRESS_LIMIT = 60;
const ITEM_LIMIT = 300;
const LOOKUP_LIMIT = 30;
const BODY_MAX: Record<ItemKind, number> = { class: 8 * 1024, event: 64 * 1024 };
const DEVICE_ID = /^[0-9a-f]{32}$/;

interface PublicItem {
  id: string;
  kind: ItemKind;
  name: string;
  form_title: string | null;
  form_description: string | null;
  archived_at: number | null;
}

/** SC-1: lowercase input is uppercased before lookup. Deleted items do not exist here. */
const itemByCode = (db: D1Database, code: string) =>
  db
    .prepare('SELECT id, kind, name, form_title, form_description, archived_at FROM items WHERE code = ? AND deleted_at IS NULL')
    .bind(code.toUpperCase())
    .first<PublicItem>();

function rateLimited(c: Context, retryAfter: number): Response {
  c.header('Retry-After', String(retryAfter));
  return fail(c, 429, 'RATE_LIMITED', 'Too many requests. Wait a moment and try again.', { retryAfter });
}

/** SC-13 unknown-code lookups per address hash: 404 until the limit, then 429. */
async function unknownCode(c: Context<AppEnv>, addrHash: string, now: number): Promise<Response> {
  const r = await takeRateLimit(c.env.DB, `lookup:${addrHash}`, LOOKUP_LIMIT, WINDOW_MS, now);
  if (!r.allowed) return rateLimited(c, r.retryAfter);
  return fail(c, 404, 'NOT_FOUND', MESSAGES.NOT_FOUND);
}

/** GET /api/public/items/:code: `{kind, name, open, sittingId, form?}` and nothing else (US-005-AC4). */
async function viewItem(c: Context<AppEnv>): Promise<Response> {
  const db = c.env.DB;
  const now = clockFrom(c.env).now();
  const item = await itemByCode(db, c.req.param('code')!);
  if (!item) return unknownCode(c, await addressHash(c.env, c.req.raw, now), now);
  const open = item.archived_at === null ? await openSitting(db, item.id) : null;
  const body = { kind: item.kind, name: item.name, open: open !== null, sittingId: open?.id ?? null };
  if (item.kind === 'class') return c.json(body);
  const questions = open ? snapshotQuestions(open) : await loadQuestions(db, item.id);
  return c.json({ ...body, form: { title: item.form_title ?? item.name, description: item.form_description ?? '', questions } });
}

/**
 * SC-13 submission limits, checked before any write. Every counter is read first; only when all
 * are within their limits is each one counted, so a refused request changes no counter.
 */
async function submissionLimits(c: Context<AppEnv>, item: PublicItem, addrHash: string, now: number): Promise<Response | null> {
  const header = c.req.header('X-Device-Id');
  const device = header !== undefined && DEVICE_ID.test(header) ? `device|${header}` : `address|${addrHash}`;
  const rules = [
    { key: `subdev:${await sha256Hex(`${item.id}|${device}`)}`, limit: DEVICE_LIMIT[item.kind] },
    { key: `subaddr:${await sha256Hex(`${item.id}|${addrHash}`)}`, limit: ADDRESS_LIMIT },
    { key: `subitem:${await sha256Hex(item.id)}`, limit: ITEM_LIMIT },
  ];
  const db = c.env.DB;
  for (const r of rules) {
    const state = await peekRateLimit(db, r.key, r.limit, WINDOW_MS, now);
    if (!state.allowed) return rateLimited(c, state.retryAfter);
  }
  for (const r of rules) {
    const state = await takeRateLimit(db, r.key, r.limit, WINDOW_MS, now);
    if (!state.allowed) return rateLimited(c, state.retryAfter);
  }
  return null;
}

/** The 422 detail for a body the shared schemas refuse (US-074-AC1: text gets rule and limit). */
function bodyProblem(c: Context, kind: ItemKind, raw: unknown): Response {
  const schema = kind === 'class' ? classSubmissionBody : eventSubmissionBody;
  const issue = schema.safeParse(raw).error?.issues[0];
  const field = issue && issue.path.length > 0 ? issue.path.map(String).join('.') : undefined;
  // A string refused by the schema for its length gets the broken bound (class text 1-300, answers 0-2000).
  const value = issue ? issue.path.reduce<unknown>((v, k) => (v !== null && typeof v === 'object' ? (v as Record<PropertyKey, unknown>)[k] : undefined), raw) : undefined;
  const bounds = field === 'text' ? [1, 300] : issue?.path.length === 2 && issue.path[0] === 'answers' ? [0, 2000] : null;
  if (bounds && typeof value === 'string') {
    const problem = lengthProblem(cleanText(value), bounds[0]!, bounds[1]!);
    if (problem) return fail(c, 422, 'VALIDATION', MESSAGES.VALIDATION, { field, ...problem });
  }
  return validationError(c, field);
}

const received = (c: Context, status: 200 | 201) => c.json({ status: 'received' as const }, status);
const sessionClosed = (c: Context) => fail(c, 409, 'SESSION_CLOSED', 'This session has ended.');

/** POST /api/public/items/:code/submissions (US-067, US-074, US-075, US-061). */
async function submit(c: Context<AppEnv>): Promise<Response> {
  const db = c.env.DB;
  const now = clockFrom(c.env).now();
  const addrHash = await addressHash(c.env, c.req.raw, now);
  const item = await itemByCode(db, c.req.param('code')!);
  if (!item) return unknownCode(c, addrHash, now);

  // US-074-AC4: size before any parsing.
  const max = BODY_MAX[item.kind];
  const tooLarge = () => fail(c, 413, 'TOO_LARGE', 'This is too long to send.');
  if (Number(c.req.header('Content-Length') ?? 0) > max) return tooLarge();
  const bytes = await c.req.arrayBuffer();
  if (bytes.byteLength > max) return tooLarge();
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return validationError(c);
  }
  const parsed = parseBody(c, 'POST /api/public/items/:code/submissions', raw);
  if (!parsed.ok) return bodyProblem(c, item.kind, raw);
  const body = parsed.data;
  if (item.kind === 'class' && !('text' in body)) return validationError(c, 'text');
  if (item.kind === 'event' && !('answers' in body)) return validationError(c, 'answers');

  // US-067-AC4: a repeat is acknowledged without counting or writing anything.
  const seen = await db.prepare('SELECT 1 AS x FROM submissions WHERE submission_id = ?').bind(body.submissionId).first();
  if (seen) return received(c, 200);

  const limited = await submissionLimits(c, item, addrHash, now);
  if (limited) return limited;

  const open = item.archived_at === null ? await openSitting(db, item.id) : null;
  if (!open) return sessionClosed(c);
  let payload: unknown;
  if ('answers' in body) {
    if (body.sittingId !== open.id) return fail(c, 409, 'FORM_CHANGED', 'This form was updated. Load the new version to continue.');
    const check = checkAnswers(snapshotQuestions(open), body.answers);
    if (!check.ok) return fail(c, 422, 'VALIDATION', MESSAGES.VALIDATION, check.problem);
    payload = { answers: check.answers };
  } else {
    // US-061-AC1: a class question goes to the open sitting whatever sittingId says.
    payload = { text: body.text };
  }

  // The row number is the sitting's next_row, taken and advanced in the same batch. The advance
  // only runs when this request's row was inserted at the current next_row, so a repeated
  // submissionId (ON CONFLICT DO NOTHING) moves nothing.
  const results = await runBatch(c.env, [
    db
      .prepare(
        `INSERT INTO submissions (submission_id, sitting_id, item_id, received_at, row_number, payload_json, hidden, sheet_status, attempts, next_attempt_at)
         SELECT ?1, s.id, s.item_id, ?2, s.next_row, ?3, 0, 'pending', 0, ?2 FROM sittings s WHERE s.id = ?4 AND s.stopped_at IS NULL
         ON CONFLICT (submission_id) DO NOTHING`,
      )
      .bind(body.submissionId, now, JSON.stringify(payload), open.id),
    db
      .prepare(
        `UPDATE sittings SET next_row = next_row + 1, submission_count = submission_count + 1
         WHERE id = ?1 AND EXISTS (SELECT 1 FROM submissions u WHERE u.submission_id = ?2 AND u.sitting_id = sittings.id AND u.row_number = sittings.next_row)`,
      )
      .bind(open.id, body.submissionId),
  ]);
  if (results[0]!.meta.changes === 1) {
    scheduleFlush(c.executionCtx, c.env, item.id);
    return received(c, 201);
  }
  const repeat = await db.prepare('SELECT 1 AS x FROM submissions WHERE submission_id = ?').bind(body.submissionId).first();
  return repeat ? received(c, 200) : sessionClosed(c);
}

export function registerPublicRoutes(app: Hono<AppEnv>): void {
  app.get('/api/public/items/:code', viewItem);
  app.post('/api/public/items/:code/submissions', submit);
}
