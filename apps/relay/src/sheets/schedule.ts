// Called after every accepted submission (US-069-AC1): flush the item in the background. The
// response never waits for Google, and a failing flush never reaches the request.
import type { ExecutionContext } from 'hono';
import type { Env } from '../env.ts';
import { flushItem } from './flush.ts';

export function scheduleFlush(ctx: ExecutionContext, env: Env, itemId: string): void {
  ctx.waitUntil(
    flushItem(env, itemId, { coalesce: true }).catch((err: unknown) => {
      console.error(`background flush failed: ${err instanceof Error ? err.name : 'unknown'}`);
    }),
  );
}
