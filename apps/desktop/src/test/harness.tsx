// Component-test harness: mocked Tauri IPC (credential store in a map) and a stubbed relay fetch.
// Every IPC call and every request lands in one ordered log so tests can check the order of effects.
import { clearMocks, mockIPC } from '@tauri-apps/api/mocks';
import { cleanup, render } from '@testing-library/react';
import { vi } from 'vitest';
import { App } from '../App.tsx';

export const FIXTURE_KEY = 'K7QM4TX9WR2D8HNB';
export const FIXTURE_DISPLAY = 'K7QM-4TX9-WR2D-8HNB';

export type LogEntry = { kind: 'ipc'; cmd: string; args: unknown } | { kind: 'fetch'; method: string; path: string; auth: string | null; body: unknown };

export interface Harness {
  log: LogEntry[];
  store: Map<string, string>;
  ipc: (cmd: string) => LogEntry[];
  requests: () => Array<Extract<LogEntry, { kind: 'fetch' }>>;
}

export type FetchReply = { status: number; body?: unknown } | 'network' | 'hang';
export type FetchHandler = (req: { method: string; path: string; auth: string | null; body: unknown }) => FetchReply | Promise<FetchReply>;

export interface HarnessOptions {
  stored?: string | null;
  pending?: string | null;
  keyGetError?: string;
  keySetError?: string;
  fetch?: FetchHandler;
  /** Answers for commands the harness does not know (qr_open, ...). Return undefined to fall through. */
  ipc?: (cmd: string, args: unknown) => unknown;
  /** Mock the Tauri event system so `emit` reaches `listen` (S8: qr-fullscreen-changed, qr-closed, ...). */
  events?: boolean;
}

export function errorBody(code: string, message = code) {
  return { error: { code, message } };
}

export function setupHarness(opts: HarnessOptions = {}): Harness {
  const log: LogEntry[] = [];
  const store = new Map<string, string>();
  if (opts.stored) store.set('workspace-key', opts.stored);
  if (opts.pending) store.set('workspace-key-pending', opts.pending);
  mockIPC((cmd, args) => {
    log.push({ kind: 'ipc', cmd, args });
    const a = args as { key?: string };
    const custom = opts.ipc?.(cmd, args);
    if (custom !== undefined) return custom;
    switch (cmd) {
      case 'key_get':
        if (opts.keyGetError) throw new Error(opts.keyGetError);
        return store.get('workspace-key') ?? null;
      case 'key_set':
        if (opts.keySetError) throw new Error(opts.keySetError);
        store.set('workspace-key', a.key!);
        return null;
      case 'key_delete':
        store.delete('workspace-key');
        return null;
      case 'key_pending_get':
        return store.get('workspace-key-pending') ?? null;
      case 'key_pending_set':
        store.set('workspace-key-pending', a.key!);
        return null;
      case 'key_pending_delete':
        store.delete('workspace-key-pending');
        return null;
      case 'plugin:app|version':
        return '9.9.9';
      default:
        return null;
    }
  }, opts.events ? { shouldMockEvents: true } : undefined);
  const handler: FetchHandler = opts.fetch ?? (() => ({ status: 200, body: { ok: true } }));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      const auth = new Headers(init?.headers).get('Authorization');
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      const req = { method: init?.method ?? 'GET', path: url.pathname + url.search, auth, body };
      log.push({ kind: 'fetch', ...req });
      const reply = await handler(req);
      if (reply === 'network') throw new TypeError('Failed to fetch');
      if (reply === 'hang') {
        return new Promise<Response>((_res, rej) => init?.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError'))));
      }
      return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
        status: reply.status,
        headers: { 'Content-Type': 'application/json' },
      });
    }),
  );
  return {
    log,
    store,
    ipc: (cmd) => log.filter((e) => e.kind === 'ipc' && e.cmd === cmd),
    requests: () => log.filter((e): e is Extract<LogEntry, { kind: 'fetch' }> => e.kind === 'fetch'),
  };
}

export function teardownHarness(): void {
  cleanup();
  clearMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  localStorage.clear();
  sessionStorage.clear();
}

export function renderApp() {
  return render(<App />);
}

export const STATUS_OK = {
  status: 200,
  body: { publicBaseUrl: 'http://localhost:8787', google: { state: 'fake', lastError: null, lastSuccessAt: null }, pendingWrites: 0, serverTime: '2026-12-01T00:00:00Z' },
};
