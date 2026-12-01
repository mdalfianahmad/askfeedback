// Area B routes: GET/POST /api/items, GET/PATCH/DELETE /api/items/:id.
import { generateItemCode } from '@askfeedback/shared';
import type { Context } from 'hono';
import { runBatch } from '../batch.ts';
import { readBody } from '../body.ts';
import { clockFrom } from '../clock.ts';
import type { AppEnv } from '../env.ts';
import { testHooks } from '../env.ts';
import { MESSAGES, fail } from '../errors.ts';
import { newId } from '../ids.ts';
import { nameKey } from '../names.ts';
import type { HostRoute } from './types.ts';

/** US-013-AC5: one attempt plus up to five retries when a code collides. */
const CODE_RETRIES = 5;

type Kind = 'class' | 'event';

interface ItemRow {
  id: string;
  kind: Kind;
  name: string;
  code: string;
  form_title: string | null;
  form_description: string | null;
  form_version: number;
  spreadsheet_url: string | null;
  spreadsheet_state: 'pending' | 'ready' | 'missing';
  archived_at: number | null;
  created_at: number;
  sittings_count: number;
  submissions_count: number;
  question_count: number;
  last_run_at: number | null;
  is_open: number;
}

const ITEM_SELECT = `
  SELECT i.id, i.kind, i.name, i.code, i.form_title, i.form_description, i.form_version, i.spreadsheet_url,
         i.spreadsheet_state, i.archived_at, i.created_at,
         (SELECT COUNT(*) FROM sittings s WHERE s.item_id = i.id) AS sittings_count,
         (SELECT COALESCE(SUM(s.submission_count), 0) FROM sittings s WHERE s.item_id = i.id) AS submissions_count,
         (SELECT COUNT(*) FROM form_questions q WHERE q.item_id = i.id) AS question_count,
         (SELECT MAX(s.started_at) FROM sittings s WHERE s.item_id = i.id) AS last_run_at,
         EXISTS (SELECT 1 FROM sittings s WHERE s.item_id = i.id AND s.stopped_at IS NULL) AS is_open
  FROM items i
  WHERE i.deleted_at IS NULL`;

/** US-012-AC1 order: open first, then last run newest first (never-run last), then created newest first. */
const ITEM_ORDER = 'ORDER BY is_open DESC, last_run_at IS NULL, last_run_at DESC, i.created_at DESC';

const NO_OPEN_SITTING = 'NOT EXISTS (SELECT 1 FROM sittings s WHERE s.item_id = items.id AND s.stopped_at IS NULL)';

function toApi(row: ItemRow) {
  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    code: row.code,
    status: row.is_open ? ('open' as const) : ('not_open' as const),
    archived: row.archived_at !== null,
    sittingsCount: row.sittings_count,
    submissionsCount: row.submissions_count,
    questionCount: row.question_count,
    lastRunAt: row.last_run_at,
    spreadsheetUrl: row.spreadsheet_url,
    spreadsheetState: row.spreadsheet_state,
    createdAt: row.created_at,
  };
}

const loadRow = (db: D1Database, id: string) => db.prepare(`${ITEM_SELECT} AND i.id = ?`).bind(id).first<ItemRow>();

const notFound = (c: Context) => fail(c, 404, 'NOT_FOUND', 'That class or event was not found.');
const sessionOpen = (c: Context) => fail(c, 409, 'SESSION_OPEN', MESSAGES.SESSION_OPEN);
const nameTaken = (c: Context, kind: Kind) =>
  fail(c, 409, 'NAME_TAKEN', kind === 'class' ? 'A class with this name already exists.' : 'An event with this name already exists.');

/**
 * US-014-AC2 name uniqueness without a read-then-write race. Names are compared in JavaScript
 * (Unicode case), so every name write carries a compare-and-swap on the `kv` row below: the write
 * lands only if no other name write happened since this request read the names.
 */
const NAMES_VERSION = 'items.names_version';
/** A writer that keeps losing the swap gives up after this many rounds (500). */
const NAME_ROUNDS = 8;

interface NameSnapshot {
  version: string;
  taken: boolean;
}

async function readNames(db: D1Database, kind: Kind, name: string, exceptId?: string): Promise<NameSnapshot> {
  const [version, rows] = await db.batch([
    db.prepare('SELECT value FROM kv WHERE key = ?').bind(NAMES_VERSION),
    db.prepare('SELECT id, name FROM items WHERE kind = ? AND deleted_at IS NULL').bind(kind),
  ]);
  const key = nameKey(name);
  const names = rows!.results as { id: string; name: string }[];
  return {
    version: (version!.results[0] as { value: string } | undefined)?.value ?? '',
    taken: names.some((r) => r.id !== exceptId && nameKey(r.name) === key),
  };
}

/** First statement of every name write: swap the version from `seen` to `token`, or change nothing. */
const swapNamesVersion = (db: D1Database, seen: string, token: string) =>
  db
    .prepare('INSERT INTO kv (key, value) VALUES (?1, ?3) ON CONFLICT (key) DO UPDATE SET value = excluded.value WHERE kv.value = ?2')
    .bind(NAMES_VERSION, seen, token);

/** SQL condition: this batch's swap won. */
const SWAP_WON = `(SELECT value FROM kv WHERE key = '${NAMES_VERSION}') = ?`;

async function itemResponse(c: Context<AppEnv>, id: string, status: 200 | 201 = 200): Promise<Response> {
  const row = await loadRow(c.env.DB, id);
  if (!row) return notFound(c);
  return c.json(toApi(row), status);
}

async function listItems(c: Context<AppEnv>): Promise<Response> {
  const archived = c.req.query('archived') === '1';
  const db = c.env.DB;
  const [items, counts] = await db.batch([
    db.prepare(`${ITEM_SELECT} AND i.archived_at IS ${archived ? 'NOT NULL' : 'NULL'} ${ITEM_ORDER}`),
    db.prepare('SELECT COUNT(*) AS n FROM items WHERE deleted_at IS NULL AND archived_at IS NOT NULL'),
  ]);
  return c.json({
    items: (items!.results as unknown as ItemRow[]).map(toApi),
    archivedCount: (counts!.results[0] as { n: number }).n,
  });
}

async function getItem(c: Context<AppEnv>): Promise<Response> {
  const db = c.env.DB;
  const row = await loadRow(db, c.req.param('id')!);
  if (!row) return notFound(c);
  if (row.kind !== 'event') return c.json(toApi(row));
  const questions = await db
    .prepare('SELECT id, text, type, required, options_json FROM form_questions WHERE item_id = ? ORDER BY position')
    .bind(row.id)
    .all<{ id: string; text: string; type: string; required: number; options_json: string }>();
  return c.json({
    ...toApi(row),
    form: {
      title: row.form_title ?? row.name,
      description: row.form_description ?? '',
      version: row.form_version,
      questions: questions.results.map((q) => ({
        id: q.id,
        text: q.text,
        type: q.type,
        required: q.required === 1,
        options: JSON.parse(q.options_json) as string[],
      })),
    },
  });
}

/** POST /api/items (US-013, US-014): name swap, item row and create_spreadsheet job in one batch. */
async function createItem(c: Context<AppEnv>): Promise<Response> {
  const body = await readBody(c, 'POST /api/items');
  if (!body.ok) return body.response;
  const { kind } = body.data;
  // The shared itemName schema has already cleaned the name and applied the 1-80 rule (US-014-AC1).
  const name = body.data.name;

  const db = c.env.DB;
  const now = clockFrom(c.env).now();
  const nextCode = testHooks(c.env).codeGen ?? generateItemCode;
  let codeTries = 0;
  for (let round = 0; round < NAME_ROUNDS; round++) {
    const names = await readNames(db, kind, name);
    if (names.taken) return nameTaken(c, kind);
    const token = crypto.randomUUID();
    const id = newId('it');
    const code = nextCode();
    codeTries += 1;
    const form = kind === 'event' ? [name, ''] : [null, null];
    let results: D1Result[];
    try {
      results = await runBatch(c.env, [
        swapNamesVersion(db, names.version, token),
        db
          .prepare(
            `INSERT INTO items (id, kind, name, code, form_title, form_description, form_version, spreadsheet_state, created_at, updated_at)
             SELECT ?, ?, ?, ?, ?, ?, 1, 'pending', ?, ?
             WHERE ${SWAP_WON}
               AND NOT EXISTS (SELECT 1 FROM items WHERE kind = ? AND deleted_at IS NULL AND lower(name) = lower(?))`,
          )
          .bind(id, kind, name, code, form[0], form[1], now, now, token, kind, name),
        db
          .prepare(
            `INSERT INTO sheet_jobs (id, item_id, sitting_id, kind, status, attempts, next_attempt_at, created_at)
             SELECT ?, ?, NULL, 'create_spreadsheet', 'pending', 0, ?, ?
             WHERE EXISTS (SELECT 1 FROM items WHERE id = ?)`,
          )
          .bind(newId('jb'), id, now, now, id),
      ]);
    } catch (err) {
      const collision = err instanceof Error && /UNIQUE constraint failed: items\.code/.test(err.message);
      if (collision && codeTries <= CODE_RETRIES) {
        round -= 1; // a code collision is not a lost name round
        continue;
      }
      throw collision ? new Error('no free item code after retries') : err;
    }
    if (results[1]!.meta.changes === 1) return itemResponse(c, id, 201);
    // Another name write won the swap: read the names again.
  }
  throw new Error('item name check kept losing to concurrent writes');
}

/** `name` comes from the shared itemPatchBody schema, already cleaned and within 1-80 (US-014-AC1). */
async function rename(c: Context<AppEnv>, row: ItemRow, name: string): Promise<Response> {
  if (name === row.name) return c.json(toApi(row));
  const db = c.env.DB;
  const now = clockFrom(c.env).now();
  for (let round = 0; round < NAME_ROUNDS; round++) {
    const names = await readNames(db, row.kind, name, row.id);
    if (names.taken) return nameTaken(c, row.kind);
    const token = crypto.randomUUID();
    const results = await runBatch(c.env, [
      swapNamesVersion(db, names.version, token),
      db
        .prepare(
          `UPDATE items SET name = ?, updated_at = ?
           WHERE id = ? AND deleted_at IS NULL AND ${SWAP_WON}
             AND NOT EXISTS (SELECT 1 FROM items o WHERE o.kind = items.kind AND o.id <> items.id
                             AND o.deleted_at IS NULL AND lower(o.name) = lower(?))`,
        )
        .bind(name, now, row.id, token, name),
      db
        .prepare(
          `INSERT INTO sheet_jobs (id, item_id, sitting_id, kind, status, attempts, next_attempt_at, created_at)
           SELECT ?, ?, NULL, 'rename_spreadsheet', 'pending', 0, ?, ?
           WHERE EXISTS (SELECT 1 FROM items WHERE id = ? AND name = ? AND updated_at = ?) AND ${SWAP_WON}`,
        )
        .bind(newId('jb'), row.id, now, now, row.id, name, now, token),
    ]);
    if (results[1]!.meta.changes === 1) return itemResponse(c, row.id);
    if (!(await loadRow(db, row.id))) return notFound(c);
  }
  throw new Error('item name check kept losing to concurrent writes');
}

async function setArchived(c: Context<AppEnv>, row: ItemRow, archived: boolean): Promise<Response> {
  const db = c.env.DB;
  const now = clockFrom(c.env).now();
  const res = archived
    ? await db
        .prepare(`UPDATE items SET archived_at = COALESCE(archived_at, ?), updated_at = ? WHERE id = ? AND deleted_at IS NULL AND ${NO_OPEN_SITTING}`)
        .bind(now, now, row.id)
        .run()
    : await db.prepare('UPDATE items SET archived_at = NULL, updated_at = ? WHERE id = ? AND deleted_at IS NULL').bind(now, row.id).run();
  if (res.meta.changes !== 1) return (await loadRow(db, row.id)) ? sessionOpen(c) : notFound(c);
  return itemResponse(c, row.id);
}

/** PATCH /api/items/:id with `{name}` (US-015) or `{archived}` (US-016). */
async function patchItem(c: Context<AppEnv>): Promise<Response> {
  const body = await readBody(c, 'PATCH /api/items/:id');
  if (!body.ok) return body.response;
  const row = await loadRow(c.env.DB, c.req.param('id')!);
  if (!row) return notFound(c);
  return 'name' in body.data ? rename(c, row, body.data.name) : setArchived(c, row, body.data.archived);
}

/** DELETE /api/items/:id (US-017): soft delete, refused while a sitting is open. */
async function deleteItem(c: Context<AppEnv>): Promise<Response> {
  const db = c.env.DB;
  const id = c.req.param('id')!;
  const now = clockFrom(c.env).now();
  const res = await db
    .prepare(`UPDATE items SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL AND ${NO_OPEN_SITTING}`)
    .bind(now, now, id)
    .run();
  if (res.meta.changes !== 1) return (await loadRow(db, id)) ? sessionOpen(c) : notFound(c);
  return c.body(null, 204);
}

export const itemRoutes: HostRoute[] = [
  { method: 'GET', path: '/api/items', handler: listItems },
  { method: 'POST', path: '/api/items', handler: createItem },
  { method: 'GET', path: '/api/items/:id', handler: getItem },
  { method: 'PATCH', path: '/api/items/:id', handler: patchItem },
  { method: 'DELETE', path: '/api/items/:id', handler: deleteItem },
];
