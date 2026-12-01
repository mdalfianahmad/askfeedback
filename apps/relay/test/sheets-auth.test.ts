// US-070 Google access stops working; US-088-AC2 missing Google settings.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KEY_NORMALISED } from '../../../fixtures/index.ts';
import { allStoredText, host, json, rawFetch } from './helpers.ts';
import { GoogleStub } from './google-stub.ts';
import {
  CLASS_NAME,
  MINUTE,
  ask,
  context,
  createItem,
  cron,
  db,
  flush,
  freshRelay,
  googleRow,
  itemRow,
  setFault,
  start,
  submit,
  subsOf,
} from './sheets-helpers.ts';
import type { Ctx } from './sheets-helpers.ts';

let ctx: Ctx;

beforeEach(async () => {
  await freshRelay();
  ctx = context();
});

async function ready(c: Ctx = ctx) {
  const item = await createItem(c, 'class', CLASS_NAME);
  const sid = await start(c, item.id);
  await flush(c, item.id);
  return { ...item, sid };
}

const statusOf = async (c: Ctx, vars?: Record<string, unknown>) =>
  (await json<{ google: { state: string; lastError: string | null; lastSuccessAt: number | null } }>(await host(KEY_NORMALISED, { clock: c.clock, hooks: c.hooks, vars }).get('/api/status'))).google;

const googleCalls = (c: Ctx) => c.rec.calls.filter((x) => x.method !== 'refreshToken');

describe('US-070 fake driver: auth failure, pause, probe', () => {
  it('US-070-AC1: an auth error sets google_state.state "needs_reconnect" with last_error; flushing pauses except one refreshToken probe every 10 minutes', async () => {
    const it0 = await ready();
    const failedAt = ctx.clock.now();
    await setFault({ kind: 'auth', untilMs: failedAt + 60 * MINUTE });
    await ask(ctx, it0.code, it0.sid, 'Q1?');
    expect(await googleRow()).toMatchObject({ state: 'needs_reconnect', last_error: 'fake auth (injected)', last_failure_at: failedAt });
    ctx.rec.calls.length = 0;
    for (let m = 1; m <= 25; m++) {
      ctx.clock.set(failedAt + m * MINUTE);
      await ask(ctx, it0.code, it0.sid, `Q${m + 1}?`); // background flushes
      await cron(ctx);
      await flush(ctx, it0.id);
    }
    expect(googleCalls(ctx)).toEqual([]);
    const probes = ctx.rec.calls.filter((x) => x.method === 'refreshToken');
    expect(probes).toHaveLength(2); // at +10 and +20 minutes
    expect((await googleRow())!.last_probe_at).toBe(failedAt + 20 * MINUTE);
    expect((await googleRow())!.state).toBe('needs_reconnect');
  });

  it('US-070-AC2: submissions are still accepted and queued while state is "needs_reconnect"', async () => {
    const it0 = await ready();
    await setFault({ kind: 'auth', untilMs: ctx.clock.now() + 60 * MINUTE });
    await ask(ctx, it0.code, it0.sid, 'Q1?');
    expect((await googleRow())!.state).toBe('needs_reconnect');
    for (let i = 2; i <= 5; i++) {
      ctx.clock.advance(MINUTE);
      const res = await submit(ctx, it0.code, { sittingId: it0.sid, text: `Q${i}?` });
      expect(res.status).toBe(201);
    }
    expect((await subsOf(it0.id)).map((s) => s.sheet_status)).toEqual(['pending', 'pending', 'pending', 'pending', 'pending']);
    const s = await statusOf(ctx, { GOOGLE_DRIVER: 'real', GOOGLE_CLIENT_ID: 'a', GOOGLE_CLIENT_SECRET: 'b', GOOGLE_REFRESH_TOKEN: 'c' });
    expect(s.state).toBe('needs_reconnect');
  });

  it('US-070-AC3: when a probe succeeds the state returns to "ok" and queued rows flush on the next cron', async () => {
    const it0 = await ready();
    const failedAt = ctx.clock.now();
    await setFault({ kind: 'auth', untilMs: failedAt + 5 * MINUTE });
    await ask(ctx, it0.code, it0.sid, 'Queued during the outage?');
    ctx.clock.set(failedAt + 10 * MINUTE);
    await cron(ctx); // the probe
    expect(await googleRow()).toMatchObject({ state: 'ok', last_success_at: ctx.clock.now(), last_error: null });
    expect((await subsOf(it0.id))[0]!.sheet_status).toBe('pending');
    ctx.clock.set(failedAt + 11 * MINUTE);
    await cron(ctx);
    expect((await subsOf(it0.id))[0]!.sheet_status).toBe('written');
  });

  it('US-070-AC3: a failed probe keeps "needs_reconnect" and waits another 10 minutes', async () => {
    const it0 = await ready();
    const failedAt = ctx.clock.now();
    await setFault({ kind: 'auth', untilMs: failedAt + 15 * MINUTE });
    await ask(ctx, it0.code, it0.sid, 'Q?');
    ctx.clock.set(failedAt + 10 * MINUTE);
    await cron(ctx);
    expect(await googleRow()).toMatchObject({ state: 'needs_reconnect', last_probe_at: failedAt + 10 * MINUTE });
    ctx.clock.set(failedAt + 19 * MINUTE);
    await cron(ctx);
    expect(ctx.rec.count('refreshToken')).toBe(1);
    ctx.clock.set(failedAt + 20 * MINUTE);
    await cron(ctx);
    expect((await googleRow())!.state).toBe('ok');
  });
});

// The real driver against the stub Google. Test values only; none is a real credential.
const SECRETS = {
  GOOGLE_CLIENT_ID: 'client-id-VALUE-123.apps.example',
  GOOGLE_CLIENT_SECRET: 'client-secret-VALUE-456',
  GOOGLE_REFRESH_TOKEN: '1//refresh-token-VALUE-789',
};
const REAL = { GOOGLE_DRIVER: 'real', ...SECRETS };

function realCtx(stub: GoogleStub): Ctx {
  const c = context(undefined, { fetch: stub.fetch });
  return c;
}

async function realReady(c: Ctx) {
  const { buildEnv } = await import('./helpers.ts');
  const { flushItem } = await import('../src/sheets/flush.ts');
  const item = await (async () => {
    const res = await host(KEY_NORMALISED, { clock: c.clock, hooks: c.hooks, vars: REAL }).post('/api/items', { kind: 'class', name: CLASS_NAME });
    return json<{ id: string; code: string }>(res);
  })();
  const sid = (await json<{ sitting: { id: string } }>(await host(KEY_NORMALISED, { clock: c.clock, hooks: c.hooks, vars: REAL }).post(`/api/items/${item.id}/session/start`))).sitting.id;
  await flushItem(buildEnv({ clock: c.clock, hooks: c.hooks, vars: REAL }) as never, item.id);
  return { ...item, sid };
}

const realAsk = (c: Ctx, code: string, sid: string, text: string) =>
  rawFetch('POST', `/api/public/items/${code}/submissions`, {
    clock: c.clock,
    hooks: c.hooks,
    vars: REAL,
    headers: { 'X-Device-Id': Math.random().toString(16).slice(2).padEnd(32, '0').slice(0, 32) },
    address: `198.51.100.${Math.floor(Math.random() * 200) + 1}`,
    body: { submissionId: crypto.randomUUID().replace(/-/g, ''), sittingId: sid, text },
  });

describe('US-070-AC4 google.state and lastError', () => {
  it('US-070-AC4: google.state is "fake" with the fake driver', async () => {
    expect((await statusOf(ctx)).state).toBe('fake');
  });

  it('US-070-AC4: real driver: "ok", then "degraded" once a flush failed and rows have been pending more than 60 s, then "ok" after a success', async () => {
    const stub = new GoogleStub();
    const c = realCtx(stub);
    const it0 = await realReady(c);
    expect(await statusOf(c, REAL)).toMatchObject({ state: 'ok', lastError: null, lastSuccessAt: c.clock.now() });
    stub.fail({ match: (r) => r.url.pathname.endsWith('/values:batchUpdate'), status: 503, body: { error: { code: 503, message: 'Backend Error', status: 'UNAVAILABLE' } }, times: 1 });
    const t = c.clock.now();
    expect((await realAsk(c, it0.code, it0.sid, 'Q?')).status).toBe(201);
    expect((await subsOf(it0.id))[0]!.sheet_status).toBe('pending');
    c.clock.set(t + 60_000);
    expect(await statusOf(c, REAL)).toMatchObject({ state: 'ok', lastError: 'Google 503 UNAVAILABLE Backend Error' });
    c.clock.set(t + 60_001);
    expect((await statusOf(c, REAL)).state).toBe('degraded');
    await cron(c, '* * * * *', REAL);
    expect((await subsOf(it0.id))[0]!.sheet_status).toBe('written');
    expect(await statusOf(c, REAL)).toMatchObject({ state: 'ok', lastSuccessAt: c.clock.now() });
  });

  it('US-070-AC4: real driver: invalid_grant gives "needs_reconnect"; no token or secret appears in lastError, stored errors, logs or responses', async () => {
    const stub = new GoogleStub();
    const c = realCtx(stub);
    const it0 = await realReady(c);
    const access = stub.accessToken;
    const logs: string[] = [];
    const spies = (['log', 'info', 'warn', 'error'] as const).map((m) => vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void logs.push(a.map(String).join(' '))));
    try {
      // Google echoes credentials and tokens in its error text.
      const echo = `token ${access} refresh ${SECRETS.GOOGLE_REFRESH_TOKEN} secret ${SECRETS.GOOGLE_CLIENT_SECRET} Bearer ${access}`;
      stub.fail({ match: (r) => r.url.pathname.endsWith('/values:batchUpdate'), status: 401, body: { error: { code: 401, message: echo, status: 'UNAUTHENTICATED' } } });
      stub.fail({ match: (r) => r.url.host === 'oauth2.googleapis.com', status: 400, body: { error: 'invalid_grant', error_description: echo } });
      const res = await realAsk(c, it0.code, it0.sid, 'Q?');
      expect(res.status).toBe(201);
      const google = await statusOf(c, REAL);
      expect(google.state).toBe('needs_reconnect');
      expect(google.lastError).toContain('invalid_grant');
      c.clock.advance(10 * MINUTE);
      await cron(c, '* * * * *', REAL); // the probe fails the same way
      const live = await (await host(KEY_NORMALISED, { clock: c.clock, hooks: c.hooks, vars: REAL }).get(`/api/items/${it0.id}/live`)).text();
      const status = await (await host(KEY_NORMALISED, { clock: c.clock, hooks: c.hooks, vars: REAL }).get('/api/status')).text();
      const stored = (await allStoredText(db)).replace(/"google\.access_token","[^"]*"/g, '"google.access_token","<cache>"');
      for (const text of [JSON.stringify(google), live, status, stored, logs.join('\n')]) {
        for (const secret of [access, ...Object.values(SECRETS), 'ya29.']) expect(text).not.toContain(secret);
      }
      expect(stored).toContain('needs_reconnect');
    } finally {
      for (const s of spies) s.mockRestore();
    }
  });
});

describe('US-088-AC2 missing Google settings', () => {
  const PROD = { ENVIRONMENT: 'production', PUBLIC_BASE_URL: 'https://relay.example.org', GOOGLE_DRIVER: 'real' };

  it.each([
    [{}, 'GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN'],
    [{ GOOGLE_CLIENT_ID: 'x', GOOGLE_CLIENT_SECRET: 'y' }, 'GOOGLE_REFRESH_TOKEN'],
    [{ GOOGLE_CLIENT_ID: 'x', GOOGLE_CLIENT_SECRET: '', GOOGLE_REFRESH_TOKEN: 'z' }, 'GOOGLE_CLIENT_SECRET'],
  ])('US-088-AC2: GOOGLE_DRIVER=real with %j: host and public routes work, google.state "needs_reconnect", lastError "Google settings missing: %s"', async (given, names) => {
    const stub = new GoogleStub();
    const c = context(undefined, { fetch: stub.fetch });
    const vars = {
      ...PROD,
      GOOGLE_CLIENT_ID: undefined,
      GOOGLE_CLIENT_SECRET: undefined,
      GOOGLE_REFRESH_TOKEN: undefined,
      ...given,
    };
    const api = host(KEY_NORMALISED, { clock: c.clock, hooks: c.hooks, vars });
    const created = await api.post('/api/items', { kind: 'class', name: CLASS_NAME });
    expect(created.status).toBe(201);
    const item = await json<{ id: string; code: string }>(created);
    const started = await api.post(`/api/items/${item.id}/session/start`);
    expect(started.status).toBe(200);
    const sid = (await json<{ sitting: { id: string } }>(started)).sitting.id;
    const view = await rawFetch('GET', `/api/public/items/${item.code}`, { clock: c.clock, vars });
    expect(view.status).toBe(200);
    const sub = await rawFetch('POST', `/api/public/items/${item.code}/submissions`, {
      clock: c.clock,
      hooks: c.hooks,
      vars,
      headers: { 'X-Device-Id': 'c'.repeat(32) },
      body: { submissionId: 'e'.repeat(32), sittingId: sid, text: 'Q?' },
    });
    expect(sub.status).toBe(201);
    await cron(c, '* * * * *', vars);
    const status = await json<{ google: { state: string; lastError: string } }>(await api.get('/api/status'));
    expect(status.google).toMatchObject({ state: 'needs_reconnect', lastError: `Google settings missing: ${names}` });
    const live = await json<{ google: { state: string; lastError: string } }>(await api.get(`/api/items/${item.id}/live`));
    expect(live.google).toMatchObject({ state: 'needs_reconnect', lastError: `Google settings missing: ${names}` });
    // Nothing reached Google and nothing was lost.
    expect(stub.requests).toEqual([]);
    expect(c.rec.calls).toEqual([]);
    expect((await subsOf(item.id))[0]!.sheet_status).toBe('pending');
    expect((await itemRow(item.id))!.spreadsheet_state).toBe('pending');
  });
});
