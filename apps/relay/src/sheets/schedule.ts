// Hook called after every accepted submission (US-067). S3 ships it as a documented no-op so the
// submission path never reaches Google; S4 replaces the body with the real flush scheduling
// (for example `ctx.waitUntil(flushItem(env, itemId))`). It must never throw into the request.
import type { ExecutionContext } from 'hono';
import type { Env } from '../env.ts';

export function scheduleFlush(_ctx: ExecutionContext, _env: Env, _itemId: string): void {
  // Intentionally empty until S4.
}
