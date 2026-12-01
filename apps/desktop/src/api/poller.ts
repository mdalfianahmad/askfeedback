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

const running = new Set<Poller>();

export function createPoller<T>(fn: (signal: AbortSignal) => Promise<T>, intervalMs: number, handlers: PollerHandlers<T> = {}): Poller {
  let active = false;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let inflight: AbortController | undefined;

  const schedule = (ms: number) => {
    if (active) timer = setTimeout(tick, ms);
  };

  async function tick() {
    timer = undefined;
    if (!active || inflight) return;
    const ctl = new AbortController();
    inflight = ctl;
    const timeout = setTimeout(() => ctl.abort(), POLL_TIMEOUT_MS);
    // A request that ignores the abort still counts as failed at 8 s.
    const timedOut = new Promise<never>((_r, reject) =>
      ctl.signal.addEventListener('abort', () => reject(new Error(`no answer in ${POLL_TIMEOUT_MS / 1000} s`))),
    );
    try {
      const value = await Promise.race([fn(ctl.signal), timedOut]);
      if (!active || inflight !== ctl) return;
      failures = 0;
      handlers.onResult?.(value);
      schedule(intervalMs);
    } catch (err) {
      if (!active || inflight !== ctl) return;
      failures += 1;
      handlers.onError?.(err, failures);
      schedule(BACKOFF_MS[Math.min(failures, BACKOFF_MS.length) - 1]!);
    } finally {
      clearTimeout(timeout);
      if (inflight === ctl) inflight = undefined;
    }
  }

  const poller: Poller = {
    start() {
      if (active) return;
      active = true;
      failures = 0;
      running.add(poller);
      void tick();
    },
    stop() {
      active = false;
      running.delete(poller);
      if (timer) clearTimeout(timer);
      timer = undefined;
      inflight?.abort();
      inflight = undefined;
    },
    get running() {
      return active;
    },
  };
  return poller;
}

/** US-009-AC1: stop every running poller. */
export function stopAllPollers(): void {
  for (const p of [...running]) p.stop();
}

/** Number of running pollers (tests and diagnostics). */
export function activePollerCount(): number {
  return running.size;
}
