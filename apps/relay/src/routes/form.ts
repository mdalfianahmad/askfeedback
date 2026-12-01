// PUT /api/items/:id/form (US-040, US-043, US-045, US-046): replace an event form.
import type { Context } from 'hono';
import { runBatch } from '../batch.ts';
import { readBody } from '../body.ts';
import { clockFrom } from '../clock.ts';
import type { AppEnv } from '../env.ts';
import { MESSAGES, fail } from '../errors.ts';
import { loadForm } from '../forms.ts';
import type { FormItemRow } from '../forms.ts';
import { newId } from '../ids.ts';
import type { HostRoute } from './types.ts';

const OPEN = 'EXISTS (SELECT 1 FROM sittings s WHERE s.item_id = ?1 AND s.stopped_at IS NULL)';

const loadEvent = (db: D1Database, id: string) =>
  db
    .prepare(`SELECT id, name, form_title, form_description, form_version, ${OPEN.replace('?1', 'items.id')} AS is_open
              FROM items WHERE id = ? AND kind = 'event' AND deleted_at IS NULL`)
    .bind(id)
    .first<FormItemRow & { is_open: number }>();

/**
 * The whole form is replaced in one batch. Its first statement claims a per-request token in `kv`
 * only while the version matches and no sitting is open; every later statement runs only under
 * that token, so a concurrent Start or save makes the whole batch a no-op. The last statement
 * deletes the claim, so no kv row outlives the request.
 */
async function putForm(c: Context<AppEnv>): Promise<Response> {
  const body = await readBody(c, 'PUT /api/items/:id/form');
  if (!body.ok) return body.response;
  const db = c.env.DB;
  const id = c.req.param('id')!;
  const now = clockFrom(c.env).now();

  const item = await loadEvent(db, id);
  if (!item) return fail(c, 404, 'NOT_FOUND', 'That event was not found.');
  if (item.is_open) return fail(c, 409, 'SESSION_OPEN', MESSAGES.SESSION_OPEN);
  const { title, description, questions, version } = body.data;
  if (version !== item.form_version) return stale(c, item);

  // Question ids persist across saves (phones keep answers by id); ids not on this form are replaced.
  const current = await db.prepare('SELECT id FROM form_questions WHERE item_id = ?').bind(id).all<{ id: string }>();
  const free = new Set(current.results.map((r) => r.id));
  const ids = questions.map((q) => {
    if (q.id !== undefined && free.delete(q.id)) return q.id;
    return newId('fq');
  });

  const token = crypto.randomUUID();
  const key = `form.put:${id}`;
  const owned = '(SELECT value FROM kv WHERE key = ?) = ?';
  const results = await runBatch(c.env, [
    db
      .prepare(
        `INSERT INTO kv (key, value, expires_at) SELECT ?2, ?3, NULL
         WHERE EXISTS (SELECT 1 FROM items WHERE id = ?1 AND deleted_at IS NULL AND form_version = ?4) AND NOT ${OPEN}
         ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
      )
      .bind(id, key, token, version),
    db
      .prepare(`UPDATE items SET form_title = ?, form_description = ?, form_version = form_version + 1, updated_at = ? WHERE id = ? AND ${owned}`)
      .bind(title, description, now, id, key, token),
    db.prepare(`DELETE FROM form_questions WHERE item_id = ? AND ${owned}`).bind(id, key, token),
    ...questions.map((q, position) =>
      db
        .prepare(
          `INSERT INTO form_questions (id, item_id, position, text, type, required, options_json)
           SELECT ?, ?, ?, ?, ?, ?, ? WHERE ${owned}`,
        )
        .bind(ids[position]!, id, position, q.text, q.type, q.required ? 1 : 0, JSON.stringify(q.options), key, token),
    ),
    // Release the claim in the same batch, so no row is left per event.
    db.prepare('DELETE FROM kv WHERE key = ? AND value = ?').bind(key, token),
  ]);
  if (results[1]!.meta.changes === 1) return c.json({ version: version + 1 });

  // Lost to a concurrent Start, save or delete.
  const now2 = await loadEvent(db, id);
  if (!now2) return fail(c, 404, 'NOT_FOUND', 'That event was not found.');
  if (now2.is_open) return fail(c, 409, 'SESSION_OPEN', MESSAGES.SESSION_OPEN);
  return stale(c, now2);
}

async function stale(c: Context<AppEnv>, item: FormItemRow): Promise<Response> {
  return fail(c, 409, 'FORM_STALE', 'These questions were changed on another computer.', await loadForm(c.env.DB, item));
}

export const formRoutes: HostRoute[] = [{ method: 'PUT', path: '/api/items/:id/form', handler: putForm }];
