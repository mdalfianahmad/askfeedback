// Multi-statement writes go through one D1 batch (all or nothing).
import type { Env } from './env.ts';
import { testHooks } from './env.ts';

/** Runs `statements` as one D1 batch. A development test hook may inject a failing statement. */
export function runBatch(env: Env, statements: D1PreparedStatement[]): Promise<D1Result[]> {
  const fault = testHooks(env).batchFault;
  if (!fault) return env.DB.batch(statements);
  const out: D1PreparedStatement[] = [];
  statements.forEach((s, i) => {
    if (fault(i)) out.push(env.DB.prepare('SELECT 1 FROM injected_fault'));
    out.push(s);
  });
  return env.DB.batch(out);
}
