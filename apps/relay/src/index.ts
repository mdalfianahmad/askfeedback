import { Hono } from 'hono';
import { configProblems } from './config.ts';
import type { Env } from './env.ts';
import { MESSAGES, fail } from './errors.ts';

export const app = new Hono<{ Bindings: Env }>();

// US-088: every request is refused while the configuration is dangerous.
app.use('*', async (c, next) => {
  const problems = configProblems(c.env);
  if (problems.length > 0) {
    console.error(`MISCONFIGURED: check ${problems.join(', ')}`);
    return fail(c, 500, 'MISCONFIGURED', MESSAGES.MISCONFIGURED);
  }
  await next();
});

// Harness route for the smoke tests and the e2e web server readiness check.
app.get('/api/health', (c) => c.json({ ok: true }));

app.notFound((c) => fail(c, 404, 'NOT_FOUND', MESSAGES.NOT_FOUND));

export default app;
