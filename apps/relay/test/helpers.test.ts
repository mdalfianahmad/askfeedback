// TESTING.md section 3: expectDenied must never read a missing route or a crash as "locked down".
import { describe, expect, it } from 'vitest';
import { KEY_NORMALISED } from '../../../fixtures/index.ts';
import { KEY_HASH } from '../../../fixtures/seed.ts';
import { expectDenied, host, sha256 } from './helpers.ts';

const envelope = (status: number) =>
  new Response(JSON.stringify({ error: { code: 'X', message: 'x' } }), { status, headers: { 'Content-Type': 'application/json' } });

describe('harness helpers', () => {
  it('expectDenied throws on a missing route (404) instead of passing', async () => {
    const res = await host(KEY_NORMALISED).get('/api/no-such-route');
    expect(res.status).toBe(404);
    await expect(expectDenied(res)).rejects.toThrow(/expected a denial \(401\/429\), got 404/);
  });

  it('expectDenied throws on 500 and 200, and passes 401 and 429 with the envelope', async () => {
    await expect(expectDenied(envelope(500))).rejects.toThrow(/got 500/);
    await expect(expectDenied(envelope(200))).rejects.toThrow(/got 200/);
    await expect(expectDenied(new Response('nope', { status: 401 }))).rejects.toThrow();
    await expect(expectDenied(envelope(401))).resolves.toBeDefined();
    await expect(expectDenied(envelope(429))).resolves.toBeDefined();
  });

  it('fixture KEY_HASH is sha256 of the fixture key', async () => {
    expect(await sha256(KEY_NORMALISED)).toBe(KEY_HASH);
  });
});
