// Request bodies are parsed only with the shared SC-9 schemas (US-092-AC6, relay half).
import { requestBodySchemas } from '@askfeedback/shared';
import type { Context } from 'hono';
import { MESSAGES, fail } from './errors.ts';

export type BodyRoute = keyof typeof requestBodySchemas;
export type BodyOf<K extends BodyRoute> = ReturnType<(typeof requestBodySchemas)[K]['parse']>;

export type BodyResult<K extends BodyRoute> = { ok: true; data: BodyOf<K> } | { ok: false; response: Response };

export const validationError = (c: Context, field?: string) =>
  fail(c, 422, 'VALIDATION', MESSAGES.VALIDATION, field ? { field } : undefined);

export async function readBody<K extends BodyRoute>(c: Context, route: K): Promise<BodyResult<K>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    return { ok: false, response: validationError(c) };
  }
  const parsed = requestBodySchemas[route].safeParse(raw);
  if (!parsed.success) {
    const path = parsed.error.issues[0]?.path ?? [];
    return { ok: false, response: validationError(c, path.length > 0 ? path.map(String).join('.') : undefined) };
  }
  return { ok: true, data: parsed.data as BodyOf<K> };
}
