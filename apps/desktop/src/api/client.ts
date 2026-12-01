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
  /** US-009: called once per 401 on a stored-key call, before the error is thrown. */
  onUnauthorized: (err: ApiError) => void;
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

export function createApi(opts: ApiOptions): Api {
  void opts;
  throw new Error('not implemented');
}
