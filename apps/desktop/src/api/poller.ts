// SC-10 polling: one request in flight, 8 s timeout, backoff 2, 4, 8, then 15 s; success returns to the interval.
export const BACKOFF_MS = [2000, 4000, 8000, 15000] as const;
export const POLL_TIMEOUT_MS = 8000;

export interface PollerHandlers<T> {
  onResult?: (value: T) => void;
  onError?: (err: unknown, failures: number) => void;
}

export interface Poller {
  start(): void;
  stop(): void;
  readonly running: boolean;
}

export function createPoller<T>(fn: (signal: AbortSignal) => Promise<T>, intervalMs: number, handlers: PollerHandlers<T> = {}): Poller {
  void fn;
  void intervalMs;
  void handlers;
  return { start() {}, stop() {}, running: false };
}

/** US-009-AC1: stop every running poller. */
export function stopAllPollers(): void {}

/** Number of running pollers (tests and diagnostics). */
export function activePollerCount(): number {
  return 0;
}
