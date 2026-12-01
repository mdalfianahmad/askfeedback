import { Hono } from 'hono';
import type { Env } from './env.ts';

export const app = new Hono<{ Bindings: Env }>();

// Harness route for the smoke tests. Feature routes arrive in S2.
app.get('/api/health', (c) => c.json({ ok: true }));

app.notFound((c) =>
  c.json({ error: { code: 'NOT_FOUND', message: 'There is nothing at this address.' } }, 404),
);

export default app;
