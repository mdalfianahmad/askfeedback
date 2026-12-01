import { Hono } from 'hono';
import { configProblems } from './config.ts';
import { scheduled } from './cron.ts';
import { cors } from './cors.ts';
import type { AppEnv } from './env.ts';
import { MESSAGES, fail } from './errors.ts';
import { registerPublicRoutes } from './routes/public.ts';
import { registerHostRoutes } from './routes/table.ts';
import { registerDevSheetsRoutes } from './sheets/dev.ts';
import { createWorkspace } from './routes/workspace.ts';

export const app = new Hono<AppEnv>();

// SC-9 CORS for host routes (public routes are same-origin). Runs first so that guard responses
// (500 MISCONFIGURED) also carry the origin header and the desktop can read them.
app.use('*', cors);

// US-088: every request is refused while the configuration is dangerous.
app.use('*', async (c, next) => {
  const problems = configProblems(c.env);
  if (problems.length > 0) {
    console.error(`MISCONFIGURED: check ${problems.join(', ')}`);
    return fail(c, 500, 'MISCONFIGURED', MESSAGES.MISCONFIGURED);
  }
  await next();
});

// Harness route for the smoke tests and the e2e web server readiness check. Returns no data.
app.get('/api/health', (c) => c.json({ ok: true }));

// The one keyless write: creating the workspace (US-001, US-011).
app.post('/api/workspace', createWorkspace);

// Phone routes (SC-9): no key, SC-13 limits.
registerPublicRoutes(app);

// Every host route, behind requireKey.
registerHostRoutes(app);

// US-073-AC4: fake-Google inspect and fault injection, development + fake only (404 otherwise).
registerDevSheetsRoutes(app);

app.notFound((c) => fail(c, 404, 'NOT_FOUND', MESSAGES.NOT_FOUND));

app.onError((err, c) => {
  // Error names and messages only: bound values (keys, names) never appear in D1 error text.
  console.error(`unhandled ${err.name}: ${err.message}`);
  return fail(c, 500, 'INTERNAL', MESSAGES.INTERNAL);
});

// The Worker module: Hono serves fetch; scheduled() is the every-minute cron.
export default Object.assign(app, { scheduled });
