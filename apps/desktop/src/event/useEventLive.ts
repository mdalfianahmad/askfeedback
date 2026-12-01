// The event live feed (SC-10): GET /api/items/:id/live every 2 s. An event's feed carries a count and the time of
// the latest response, never any answer. The Google state of every poll goes to the banners.
import { useCallback, useEffect, useState } from 'react';
import { createPoller } from '../api/poller.ts';
import type { PollState } from '../api/usePoller.ts';
import { useConnectivity, useReportPoll } from '../banners/Connectivity.tsx';
import { LIVE_INTERVAL_MS } from '../class/useClassLive.ts';
import { useSession } from '../session/Session.tsx';
import { getLive, type LiveResponse, type Sitting } from '../session/sessionApi.ts';

interface Held {
  loaded: boolean;
  open: boolean;
  sitting: Sitting | null;
  count: number;
  lastAt: number | null;
}

const EMPTY: Held = { loaded: false, open: false, sitting: null, count: 0, lastAt: null };

export function useEventLive(itemId: string) {
  const { api } = useSession();
  const { reportGoogle } = useConnectivity();
  const [held, setHeld] = useState<Held>(EMPTY);
  const [poll, setPoll] = useState<PollState<LiveResponse>>({ data: undefined, error: undefined, ok: null });
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    const poller = createPoller((signal) => getLive(api, itemId, 0, signal), LIVE_INTERVAL_MS, {
      onResult: (r) => {
        reportGoogle({ state: r.google.state, pendingWrites: r.pendingWrites, lastSuccessAt: r.google.lastSuccessAt });
        setPoll({ data: r, error: undefined, ok: true });
        // Only the fields an event screen needs are kept: nothing else of the answer is held.
        setHeld({ loaded: true, open: r.open, sitting: r.sitting, count: r.count, lastAt: r.lastAt ?? null });
      },
      onError: (error) => setPoll((s) => ({ data: s.data, error, ok: false })),
    });
    poller.start();
    return () => poller.stop();
  }, [api, itemId, generation, reportGoogle]);

  useReportPoll(poll);

  /** Start pressed: the new sitting begins at 0 (US-048-AC5). */
  const reset = useCallback(() => {
    setHeld((h) => ({ ...EMPTY, loaded: h.loaded, open: true }));
    setGeneration((g) => g + 1);
  }, []);
  /** Poll again now (after Stop). */
  const refresh = useCallback(() => setGeneration((g) => g + 1), []);

  return { ...held, ok: poll.ok, reset, refresh };
}
