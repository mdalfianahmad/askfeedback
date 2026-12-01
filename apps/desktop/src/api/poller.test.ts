import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { activePollerCount, createPoller, stopAllPollers } from './poller.ts';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  stopAllPollers();
  vi.useRealTimers();
});

/** A request function whose calls resolve or reject when the test says so. */
function controlled() {
  const pending: Array<{ resolve: (v: number) => void; reject: (e: unknown) => void; signal: AbortSignal }> = [];
  const times: number[] = [];
  const fn = vi.fn(
    (signal: AbortSignal) =>
      new Promise<number>((resolve, reject) => {
        times.push(Date.now());
        pending.push({ resolve, reject, signal });
      }),
  );
  return { fn, pending, times };
}

describe('SC-10 poller', () => {
  it('SC-10: runs at once, then every interval after each success', async () => {
    const t0 = Date.now();
    const c = controlled();
    createPoller(c.fn, 10_000).start();
    expect(c.fn).toHaveBeenCalledTimes(1);
    c.pending[0]!.resolve(1);
    await vi.advanceTimersByTimeAsync(9_999);
    expect(c.fn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(c.fn).toHaveBeenCalledTimes(2);
    expect(c.times.map((t) => t - t0)).toEqual([0, 10_000]);
  });

  it('SC-10: never two requests in flight, however long a request takes', async () => {
    const c = controlled();
    createPoller(c.fn, 2_000, {}).start();
    await vi.advanceTimersByTimeAsync(7_000);
    expect(c.fn).toHaveBeenCalledTimes(1);
  });

  it('SC-10: failures back off 2, 4, 8, then 15 s repeatedly; the first success returns to the interval', async () => {
    const c = controlled();
    const errors: number[] = [];
    createPoller(c.fn, 10_000, { onError: (_e, n) => errors.push(n) }).start();
    const gaps: number[] = [];
    for (let i = 0; i < 6; i++) {
      const before = Date.now();
      c.pending[i]!.reject(new Error('down'));
      await vi.advanceTimersByTimeAsync(0);
      while (c.fn.mock.calls.length === i + 1) await vi.advanceTimersByTimeAsync(500);
      gaps.push(Date.now() - before);
    }
    expect(gaps).toEqual([2_000, 4_000, 8_000, 15_000, 15_000, 15_000]);
    expect(errors).toEqual([1, 2, 3, 4, 5, 6]);
    const before = Date.now();
    c.pending[6]!.resolve(1);
    await vi.advanceTimersByTimeAsync(0);
    while (c.fn.mock.calls.length === 7) await vi.advanceTimersByTimeAsync(500);
    expect(Date.now() - before).toBe(10_000);
  });

  it('SC-10: a request with no answer in 8 s is aborted and counts as a failure', async () => {
    const c = controlled();
    const onError = vi.fn();
    createPoller(c.fn, 10_000, { onError }).start();
    await vi.advanceTimersByTimeAsync(7_999);
    expect(c.pending[0]!.signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(c.pending[0]!.signal.aborted).toBe(true);
    expect(onError).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(c.fn).toHaveBeenCalledTimes(2);
  });

  it('SC-10: results reach onResult', async () => {
    const onResult = vi.fn();
    createPoller(async () => 42, 10_000, { onResult }).start();
    await vi.advanceTimersByTimeAsync(0);
    expect(onResult).toHaveBeenCalledWith(42);
  });

  it('US-009-AC1: stopAllPollers stops every poller; a late answer schedules nothing', async () => {
    const a = controlled();
    const b = controlled();
    createPoller(a.fn, 2_000).start();
    createPoller(b.fn, 10_000).start();
    expect(activePollerCount()).toBe(2);
    stopAllPollers();
    expect(activePollerCount()).toBe(0);
    a.pending[0]!.resolve(1);
    b.pending[0]!.reject(new Error('x'));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(a.fn).toHaveBeenCalledTimes(1);
    expect(b.fn).toHaveBeenCalledTimes(1);
  });

  it('SC-10: start twice does not double the poller', async () => {
    const c = controlled();
    const p = createPoller(c.fn, 2_000);
    p.start();
    p.start();
    expect(c.fn).toHaveBeenCalledTimes(1);
    expect(activePollerCount()).toBe(1);
  });
});
