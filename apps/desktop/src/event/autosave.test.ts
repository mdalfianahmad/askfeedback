import { ApiError } from '../api/client.ts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Autosaver, SAVE_DEBOUNCE_MS } from './autosave.ts';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const mk = (send: (d: string, v: number) => Promise<number>) => new Autosaver<string>({ initial: 'a', version: 5, send, sendable: () => true });

describe('Autosaver', () => {
  it('US-045-AC3: the version a save returns is the version the next save sends', async () => {
    const sent: Array<[string, number]> = [];
    const s = mk(async (d, v) => (sent.push([d, v]), v + 1));
    s.edit('b');
    await vi.advanceTimersByTimeAsync(SAVE_DEBOUNCE_MS);
    expect(s.get().version).toBe(6);
    s.edit('c');
    await vi.advanceTimersByTimeAsync(SAVE_DEBOUNCE_MS);
    expect(sent).toEqual([
      ['b', 5],
      ['c', 6],
    ]);
    expect(s.get().version).toBe(7);
  });

  it('US-045-AC4: once the form is stale, edit() is refused: the draft stays, nothing is scheduled, nothing is sent', async () => {
    const send = vi.fn(async () => {
      throw new ApiError(409, 'FORM_STALE', 'stale', { version: 9 });
    });
    const s = mk(send);
    s.edit('b');
    await vi.advanceTimersByTimeAsync(SAVE_DEBOUNCE_MS);
    expect(s.get().status).toBe('stale');
    s.edit('c');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(s.get().draft).toBe('b');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('US-046-AC4: once the form is locked, edit() is refused too', async () => {
    const send = vi.fn(async () => {
      throw new ApiError(409, 'SESSION_OPEN', 'open');
    });
    const s = mk(send);
    s.edit('b');
    await vi.advanceTimersByTimeAsync(SAVE_DEBOUNCE_MS);
    s.edit('c');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(s.get().status).toBe('locked');
    expect(s.get().draft).toBe('b');
    expect(send).toHaveBeenCalledTimes(1);
  });
});
