import { describe, expect, it, vi } from 'vitest';
import { ApiError, BodyValidationError, NetworkError, createApi } from './client.ts';

const KEY = 'K7QM4TX9WR2D8HNB';
const NEW_KEY = '2D8HNBK7QM4TX9WR';

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
const envelope = (code: string, message = 'msg', detail?: unknown) => ({ error: { code, message, ...(detail ? { detail } : {}) } });

function setup(respond: (url: string, init: RequestInit) => Response | Promise<Response>, key: string | null = KEY) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return respond(String(url), init ?? {});
  }) as unknown as typeof fetch;
  const onUnauthorized = vi.fn();
  const api = createApi({ baseUrl: 'http://localhost:8787', getKey: () => key, onUnauthorized, fetchImpl });
  return { api, calls, onUnauthorized };
}

const header = (init: RequestInit, name: string) => new Headers(init.headers).get(name);

describe('api client', () => {
  it('US-009-AC1: a stored-key call sends Authorization: Bearer <key>', async () => {
    const { api, calls } = setup(() => json(200, { publicBaseUrl: 'x', google: {}, pendingWrites: 0, serverTime: 't' }));
    await api.status();
    expect(calls[0]!.url).toBe('http://localhost:8787/api/status');
    expect(header(calls[0]!.init, 'Authorization')).toBe(`Bearer ${KEY}`);
  });

  it('US-009-AC1: a 401 KEY_INVALID on a stored-key call goes to the global handler once, then throws', async () => {
    const { api, onUnauthorized } = setup(() => json(401, envelope('KEY_INVALID')));
    await expect(api.status()).rejects.toMatchObject({ status: 401, code: 'KEY_INVALID' });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    await expect(api.rotateKey(NEW_KEY)).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledTimes(2);
  });

  it('US-009-AC1: a 401 on an explicit-key verify is returned to the caller, not the global handler', async () => {
    const { api, onUnauthorized, calls } = setup(() => json(401, envelope('KEY_INVALID')));
    await expect(api.verifyKey(NEW_KEY)).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).not.toHaveBeenCalled();
    expect(header(calls[0]!.init, 'Authorization')).toBe(`Bearer ${NEW_KEY}`);
  });

  it('US-009-AC1: other error statuses do not trigger the handler; the envelope is parsed', async () => {
    const { api, onUnauthorized } = setup(() => json(429, envelope('KEY_RATE_LIMITED', 'slow down', { retryAfter: 600 })));
    await expect(api.verifyKey(KEY)).rejects.toMatchObject({ status: 429, code: 'KEY_RATE_LIMITED', message: 'slow down', detail: { retryAfter: 600 } });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('US-001-AC7: a non-JSON error body still becomes an ApiError with an HTTP code', async () => {
    const { api } = setup(() => new Response('bad gateway', { status: 502 }));
    await expect(api.status()).rejects.toMatchObject({ status: 502, code: 'HTTP_502' });
  });

  it('US-001-AC7: no response becomes a NetworkError naming the reason and the relay host', async () => {
    const { api } = setup(() => {
      throw new TypeError('Failed to fetch');
    });
    const err = await api.createWorkspace(KEY).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(NetworkError);
    expect((err as NetworkError).message).toBe('Error: Failed to fetch from localhost:8787');
  });

  it('US-001-AC7: the 8 s timeout aborts and becomes a NetworkError', async () => {
    vi.useFakeTimers();
    try {
      const { api } = setup(
        (_url, init) =>
          new Promise<Response>((_res, rej) => init.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')))),
      );
      const p = api.status().catch((e: unknown) => e);
      await vi.advanceTimersByTimeAsync(8000);
      const err = await p;
      expect(err).toBeInstanceOf(NetworkError);
      expect((err as NetworkError).reason).toBe('no answer in 8 s');
    } finally {
      vi.useRealTimers();
    }
  });

  it('US-001-AC6: createWorkspace sends {key} without Authorization; 200 and 201 both succeed', async () => {
    let status = 201;
    const { api, calls } = setup(() => json(status, { ok: true }), null);
    await api.createWorkspace(KEY);
    status = 200;
    await api.createWorkspace(KEY);
    expect(calls.map((c) => [c.init.method, c.url, c.init.body])).toEqual([
      ['POST', 'http://localhost:8787/api/workspace', JSON.stringify({ key: KEY })],
      ['POST', 'http://localhost:8787/api/workspace', JSON.stringify({ key: KEY })],
    ]);
    expect(header(calls[0]!.init, 'Authorization')).toBeNull();
    expect(header(calls[0]!.init, 'Content-Type')).toBe('application/json');
  });

  it('US-092-AC6: request bodies are validated with the shared schemas before sending', async () => {
    const { api, calls } = setup(() => json(200, { ok: true }));
    await expect(api.rotateKey('K7QM-4TX9')).rejects.toBeInstanceOf(BodyValidationError);
    await expect(api.createWorkspace('k7qm4tx9wr2d8hnb')).rejects.toBeInstanceOf(BodyValidationError);
    await expect(api.request('POST', '/api/items', { bodyRoute: 'POST /api/items', body: { kind: 'class', name: '' } })).rejects.toBeInstanceOf(
      BodyValidationError,
    );
    expect(calls).toEqual([]);
    await api.rotateKey(NEW_KEY);
    expect(calls[0]!.init.body).toBe(JSON.stringify({ newKey: NEW_KEY }));
  });

  it('US-092-AC6: the parsed (cleaned) body is what is sent', async () => {
    const { api, calls } = setup(() => json(201, {}));
    await api.request('POST', '/api/items', { bodyRoute: 'POST /api/items', body: { kind: 'class', name: '  Contracts\n101 ' } });
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ kind: 'class', name: 'Contracts 101' });
  });

  it('US-009-AC1: a stored-key call with no key in memory fails without sending', async () => {
    const { api, calls, onUnauthorized } = setup(() => json(200, {}), null);
    await expect(api.status()).rejects.toMatchObject({ status: 401, code: 'KEY_INVALID' });
    expect(calls).toEqual([]);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});
