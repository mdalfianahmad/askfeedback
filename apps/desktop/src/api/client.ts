// Typed relay client (SC-9). Request bodies are checked with the shared zod schemas before sending
// (US-092-AC6). A 401 on a call made with the stored key goes to the one global handler (US-009).
import { requestBodySchemas } from '@askfeedback/shared';

export const REQUEST_TIMEOUT_MS = 8000;

/** The relay answered with an error envelope (or a non-2xx without one). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly detail?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** No response: offline, DNS, refused, CORS or the 8 s timeout. */
export class NetworkError extends Error {
  constructor(
    readonly reason: string,
    readonly host: string,
  ) {
    super(`Error: ${reason} from ${host}`);
    this.name = 'NetworkError';
  }
}

/** A body failed its shared schema; nothing was sent. */
export class BodyValidationError extends Error {
  constructor(readonly route: string, message: string) {
    super(message);
    this.name = 'BodyValidationError';
  }
}

export type BodyRoute = keyof typeof requestBodySchemas;

export interface StatusResponse {
  publicBaseUrl: string;
  google: { state: string; lastError: string | null; lastSuccessAt: string | null };
  pendingWrites: number;
  serverTime: string;
}

export interface ApiOptions {
  baseUrl: string;
  /** The key in memory, or null when disconnected. */
  getKey: () => string | null;
  /**
   * US-009: called once per 401 on a stored-key call, before the error is thrown, with the key the
   * request carried (the handler ignores a 401 for a key that is no longer current).
   */
  onUnauthorized: (err: ApiError, sentKey: string) => void;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface RequestOptions {
  body?: unknown;
  /** The schema route the body must satisfy (US-092-AC6). */
  bodyRoute?: BodyRoute;
  /** 'stored' (default): the key in memory. A string: that key, and a 401 is the caller's. 'none': no header. */
  auth?: 'stored' | 'none' | { key: string };
  signal?: AbortSignal;
}

export interface Api {
  readonly host: string;
  request<T>(method: string, path: string, opts?: RequestOptions): Promise<{ status: number; body: T }>;
  /** POST /api/workspace (no auth). 201 or 200 (identical retry) both count as success. */
  createWorkspace(key: string): Promise<void>;
  /** GET /api/workspace/verify with an explicit key; a 401 is returned to the caller, not the global handler. */
  verifyKey(key: string): Promise<void>;
  /** POST /api/workspace/rotate with the stored key. */
  rotateKey(newKey: string): Promise<void>;
  status(signal?: AbortSignal): Promise<StatusResponse>;
}

function reasonOf(err: unknown, timedOut: boolean, timeoutMs: number): string {
  if (timedOut) return `no answer in ${Math.round(timeoutMs / 1000)} s`;
  if (err instanceof Error && err.message) return err.message;
  return 'no response';
}

async function readError(res: Response): Promise<ApiError> {
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  const e = (body as { error?: { code?: unknown; message?: unknown; detail?: unknown } } | null)?.error;
  if (e && typeof e.code === 'string') {
    return new ApiError(res.status, e.code, typeof e.message === 'string' ? e.message : e.code, e.detail);
  }
  return new ApiError(res.status, `HTTP_${res.status}`, `The server answered ${res.status}.`);
}

export function createApi(opts: ApiOptions): Api {
  const base = opts.baseUrl.replace(/\/+$/, '');
  const host = new URL(base).host;
  const doFetch = opts.fetchImpl ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));
  const timeoutMs = opts.timeoutMs ?? REQUEST_TIMEOUT_MS;

  async function request<T>(method: string, path: string, ro: RequestOptions = {}): Promise<{ status: number; body: T }> {
    const auth = ro.auth ?? 'stored';
    const headers: Record<string, string> = {};
    let payload: string | undefined;
    if (ro.body !== undefined) {
      let body = ro.body;
      if (ro.bodyRoute) {
        const parsed = requestBodySchemas[ro.bodyRoute].safeParse(ro.body);
        if (!parsed.success) throw new BodyValidationError(ro.bodyRoute, parsed.error.issues.map((i) => i.message).join('; '));
        body = parsed.data;
      }
      payload = JSON.stringify(body);
      headers['Content-Type'] = 'application/json';
    }
    let sentKey = '';
    if (auth === 'stored') {
      const key = opts.getKey();
      // Nothing in memory: the same answer the relay would give, without sending the request.
      if (!key) throw new ApiError(401, 'KEY_INVALID', 'No workspace key on this computer.');
      sentKey = key;
      headers.Authorization = `Bearer ${key}`;
    } else if (auth !== 'none') {
      headers.Authorization = `Bearer ${auth.key}`;
    }

    const ctl = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      ctl.abort();
    }, timeoutMs);
    const onOuterAbort = () => ctl.abort();
    ro.signal?.addEventListener('abort', onOuterAbort);
    let res: Response;
    try {
      res = await doFetch(`${base}${path}`, { method, headers, body: payload, signal: ctl.signal });
    } catch (err) {
      throw new NetworkError(reasonOf(err, timedOut, timeoutMs), host);
    } finally {
      clearTimeout(timer);
      ro.signal?.removeEventListener('abort', onOuterAbort);
    }
    if (!res.ok) {
      const err = await readError(res);
      if (res.status === 401 && auth === 'stored') opts.onUnauthorized(err, sentKey);
      throw err;
    }
    const text = res.status === 204 ? '' : await res.text();
    return { status: res.status, body: (text ? JSON.parse(text) : null) as T };
  }

  return {
    host,
    request,
    async createWorkspace(key) {
      await request('POST', '/api/workspace', { auth: 'none', body: { key }, bodyRoute: 'POST /api/workspace' });
    },
    async verifyKey(key) {
      await request('GET', '/api/workspace/verify', { auth: { key } });
    },
    async rotateKey(newKey) {
      await request('POST', '/api/workspace/rotate', { body: { newKey }, bodyRoute: 'POST /api/workspace/rotate' });
    },
    async status(signal) {
      return (await request<StatusResponse>('GET', '/api/status', { signal })).body;
    },
  };
}
