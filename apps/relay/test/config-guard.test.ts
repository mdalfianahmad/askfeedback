// US-088: the relay refuses a dangerous configuration. Each case builds a real env object and
// sends requests through the app (US-088-AC5); nothing about the check is mocked.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KEY_NORMALISED } from '../../../fixtures/index.ts';
import { host, json, rawFetch } from './helpers.ts';

const MISCONFIGURED = { error: { code: 'MISCONFIGURED', message: 'This server is not set up correctly.' } };

const SALT_VALUE = 'salt-value-must-never-be-logged';
const PROD_URL = 'https://relay.prod.example';
const PRODUCTION = {
  ENVIRONMENT: 'production',
  GOOGLE_DRIVER: 'real',
  PUBLIC_BASE_URL: PROD_URL,
  RATE_SALT: SALT_VALUE,
};

/** One request of each kind: harness, public create, host route, unknown route. */
async function everyKindOfRequest(vars: Record<string, unknown>): Promise<Response[]> {
  return [
    await rawFetch('GET', '/api/health', { vars }),
    await rawFetch('POST', '/api/workspace', { vars, body: { key: KEY_NORMALISED } }),
    await host(KEY_NORMALISED, { vars }).get('/api/items'),
    await rawFetch('GET', '/api/nothing-here', { vars }),
  ];
}

async function expectMisconfigured(vars: Record<string, unknown>) {
  for (const res of await everyKindOfRequest(vars)) {
    expect(res.status).toBe(500);
    expect(await json(res)).toEqual(MISCONFIGURED);
  }
}

function captureLogs() {
  const lines: string[] = [];
  for (const level of ['log', 'info', 'warn', 'error'] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      lines.push(args.map(String).join(' '));
    });
  }
  return lines;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('US-088 config guard', () => {
  it('US-088-AC5: a correct production env object initialises the app and serves requests', async () => {
    const res = await rawFetch('GET', '/api/health', { vars: PRODUCTION });
    expect(res.status).toBe(200);
  });

  it('US-088-AC1: production with GOOGLE_DRIVER=fake makes every request 500 MISCONFIGURED and logs names, never values', async () => {
    const logs = captureLogs();
    await expectMisconfigured({ ...PRODUCTION, GOOGLE_DRIVER: 'fake' });
    const text = logs.join('\n');
    expect(text).toContain('ENVIRONMENT');
    expect(text).toContain('GOOGLE_DRIVER');
    expect(text).not.toMatch(/fake|production/);
    expect(text).not.toContain(SALT_VALUE);
    expect(text).not.toContain(PROD_URL);
  });

  it('US-088-AC1: development with the fake driver is allowed', async () => {
    const res = await rawFetch('GET', '/api/health', { vars: { ENVIRONMENT: 'development', GOOGLE_DRIVER: 'fake' } });
    expect(res.status).toBe(200);
  });

  it('US-088-AC3: a missing PUBLIC_BASE_URL returns MISCONFIGURED', async () => {
    await expectMisconfigured({ ...PRODUCTION, PUBLIC_BASE_URL: undefined });
    await expectMisconfigured({ ...PRODUCTION, PUBLIC_BASE_URL: '' });
  });

  it('US-088-AC3: a PUBLIC_BASE_URL not starting https:// returns MISCONFIGURED and logs only the name', async () => {
    const logs = captureLogs();
    await expectMisconfigured({ ...PRODUCTION, PUBLIC_BASE_URL: 'http://relay.prod.example' });
    await expectMisconfigured({ ...PRODUCTION, PUBLIC_BASE_URL: 'relay.prod.example' });
    // http://localhost is allowed in development only.
    await expectMisconfigured({ ...PRODUCTION, PUBLIC_BASE_URL: 'http://localhost:8787' });
    expect(logs.join('\n')).toContain('PUBLIC_BASE_URL');
    expect(logs.join('\n')).not.toContain('relay.prod.example');
  });

  it('US-088-AC3: http://localhost is accepted in development, look-alike hosts are not', async () => {
    const dev = { ENVIRONMENT: 'development', GOOGLE_DRIVER: 'fake' };
    expect((await rawFetch('GET', '/api/health', { vars: { ...dev, PUBLIC_BASE_URL: 'http://localhost:8787' } })).status).toBe(200);
    expect((await rawFetch('GET', '/api/health', { vars: { ...dev, PUBLIC_BASE_URL: 'http://localhost' } })).status).toBe(200);
    await expectMisconfigured({ ...dev, PUBLIC_BASE_URL: 'http://localhost.evil.example' });
    await expectMisconfigured({ ...dev, PUBLIC_BASE_URL: 'http://192.168.1.5:8787' });
  });

  it('US-088-AC4: a missing RATE_SALT in production returns MISCONFIGURED', async () => {
    const logs = captureLogs();
    await expectMisconfigured({ ...PRODUCTION, RATE_SALT: undefined });
    await expectMisconfigured({ ...PRODUCTION, RATE_SALT: '' });
    expect(logs.join('\n')).toContain('RATE_SALT');
  });

  it('US-088-AC4: a missing RATE_SALT in development is allowed', async () => {
    const res = await rawFetch('GET', '/api/health', { vars: { ENVIRONMENT: 'development', GOOGLE_DRIVER: 'fake', RATE_SALT: undefined } });
    expect(res.status).toBe(200);
  });

  it('US-005-AC5: a MISCONFIGURED response carries CORS for allowed origins only, so the desktop can read it', async () => {
    const vars = { ...PRODUCTION, GOOGLE_DRIVER: 'fake' };
    const pre = await rawFetch('OPTIONS', '/api/items', {
      vars,
      headers: { Origin: 'tauri://localhost', 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization' },
    });
    expect(pre.status).toBeLessThan(300);
    expect(pre.headers.get('Access-Control-Allow-Origin')).toBe('tauri://localhost');
    const res = await host(KEY_NORMALISED, { vars, headers: { Origin: 'http://tauri.localhost' } }).get('/api/items');
    expect(res.status).toBe(500);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('http://tauri.localhost');
    expect(await json(res)).toEqual(MISCONFIGURED);
    const evil = await host(KEY_NORMALISED, { vars, headers: { Origin: 'https://evil.example' } }).get('/api/items');
    expect(evil.status).toBe(500);
    expect(evil.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('US-088-AC5: an unknown ENVIRONMENT value is held to the production rules', async () => {
    await expectMisconfigured({ ...PRODUCTION, ENVIRONMENT: 'staging', GOOGLE_DRIVER: 'fake' });
    await expectMisconfigured({ ...PRODUCTION, ENVIRONMENT: undefined, RATE_SALT: undefined });
  });
});
