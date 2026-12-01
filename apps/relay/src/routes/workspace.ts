// Area A routes: POST /api/workspace (no key), verify and rotate (key, via the host route table).
import type { Context } from 'hono';
import { keyGate, keyInvalid } from '../auth.ts';
import { readBody } from '../body.ts';
import { clockFrom } from '../clock.ts';
import { sha256Hex } from '../crypto.ts';
import type { AppEnv } from '../env.ts';
import { MESSAGES, fail } from '../errors.ts';
import type { HostRoute } from './types.ts';

/**
 * POST /api/workspace: create the one workspace (US-001), or 200 on an identical retry (US-011-AC2).
 * A different key is 409 and counts as a failed key attempt (US-011-AC4).
 */
export async function createWorkspace(c: Context<AppEnv>): Promise<Response> {
  const gate = await keyGate(c);
  const locked = await gate.lockout();
  if (locked) return locked;

  const body = await readBody(c, 'POST /api/workspace');
  if (!body.ok) return body.response;

  const hash = await sha256Hex(body.data.key);
  const now = clockFrom(c.env).now();
  const inserted = await c.env.DB.prepare('INSERT INTO workspace (id, key_hash, created_at) VALUES (1, ?, ?) ON CONFLICT (id) DO NOTHING')
    .bind(hash, now)
    .run();
  if (inserted.meta.changes === 1) return c.json({ ok: true }, 201);

  const same = await c.env.DB.prepare('SELECT 1 AS ok FROM workspace WHERE id = 1 AND key_hash = ?').bind(hash).first();
  if (same) return c.json({ ok: true }, 200);

  await gate.recordFailure();
  return fail(c, 409, 'WORKSPACE_EXISTS', MESSAGES.WORKSPACE_EXISTS);
}

/** GET /api/workspace/verify (US-002-AC1): reaching the handler means the key matched. */
function verify(c: Context<AppEnv>): Response {
  return c.json({ ok: true });
}

/**
 * POST /api/workspace/rotate (US-008): one UPDATE conditioned on the caller's hash. A repeat with the
 * new key and the same newKey is a no-op 200; the loser of a race matches no row and gets 401.
 */
async function rotate(c: Context<AppEnv>): Promise<Response> {
  const body = await readBody(c, 'POST /api/workspace/rotate');
  if (!body.ok) return body.response;
  const current = c.get('keyHash');
  const next = await sha256Hex(body.data.newKey);
  if (next === current) return c.json({ ok: true });

  const now = clockFrom(c.env).now();
  const res = await c.env.DB.prepare('UPDATE workspace SET key_hash = ?, rotated_at = ? WHERE id = 1 AND key_hash = ?').bind(next, now, current).run();
  if (res.meta.changes !== 1) return keyInvalid(c);
  return c.json({ ok: true });
}

export const workspaceRoutes: HostRoute[] = [
  { method: 'GET', path: '/api/workspace/verify', handler: verify },
  { method: 'POST', path: '/api/workspace/rotate', handler: rotate },
];
