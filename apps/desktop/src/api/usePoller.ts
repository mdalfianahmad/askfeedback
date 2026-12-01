// React face of the SC-10 poller: starts on mount, stops on unmount (and on stopAllPollers).
import { useEffect, useRef, useState } from 'react';
import { createPoller } from './poller.ts';

export interface PollState<T> {
  data: T | undefined;
  error: unknown;
  /** null until the first answer; then whether the last attempt succeeded. */
  ok: boolean | null;
}

export function usePoller<T>(fn: (signal: AbortSignal) => Promise<T>, intervalMs: number, enabled = true): PollState<T> {
  const [state, setState] = useState<PollState<T>>({ data: undefined, error: undefined, ok: null });
  const fnRef = useRef(fn);
  fnRef.current = fn;
  useEffect(() => {
    if (!enabled) return;
    const p = createPoller((signal) => fnRef.current(signal), intervalMs, {
      onResult: (data) => setState({ data, error: undefined, ok: true }),
      onError: (error) => setState((s) => ({ data: s.data, error, ok: false })),
    });
    p.start();
    return () => p.stop();
  }, [intervalMs, enabled]);
  return state;
}
