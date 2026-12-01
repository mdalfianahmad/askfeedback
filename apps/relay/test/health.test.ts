import { SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

// Harness smoke test: the Worker boots under workerd and answers as an anonymous caller.
describe('relay harness', () => {
  it('GET /api/health returns 200 with no Authorization header', async () => {
    const res = await SELF.fetch('https://relay.test/api/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it('unknown /api routes are 404 with the SC-9 error envelope', async () => {
    const res = await SELF.fetch('https://relay.test/api/nope');
    expect(res.status).toBe(404);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('NOT_FOUND');
  });
});
