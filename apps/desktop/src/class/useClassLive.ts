// The class screen's live feed (SC-10): one poller every 2 s of GET /api/items/:id/live?after=<cursor>.
// The cursor and the questions held so far live in refs and state of this hook, so pausing the poller (or the
// laptop sleeping) loses nothing: the next request carries the saved cursor (US-026-AC2).
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPoller } from '../api/poller.ts';
import type { PollState } from '../api/usePoller.ts';
import { useReportPoll, useConnectivity } from '../banners/Connectivity.tsx';
import { useSession } from '../session/Session.tsx';
import { getLive, type LiveQuestion, type LiveResponse, type Sitting } from '../session/sessionApi.ts';

export const LIVE_INTERVAL_MS = 2000;

export interface ClassLiveOptions {
  /** True stops the poller; the cursor and the questions are kept. */
  paused?: boolean;
}

interface Held {
  questions: LiveQuestion[]; // newest first
  count: number;
  open: boolean;
  sitting: Sitting | null;
  loaded: boolean;
}

const EMPTY: Held = { questions: [], count: 0, open: false, sitting: null, loaded: false };

export function useClassLive(itemId: string, opts: ClassLiveOptions = {}) {
  const paused = opts.paused ?? false;
  const { api } = useSession();
  const { reportGoogle } = useConnectivity();
  const [held, setHeld] = useState<Held>(EMPTY);
  const [poll, setPoll] = useState<PollState<LiveResponse>>({ data: undefined, error: undefined, ok: null });
  const [generation, setGeneration] = useState(0);
  const cursor = useRef(0);
  const sittingId = useRef<string | null>(null);
  const hideLocal = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (paused) return;
    const poller = createPoller(
      async (signal) => {
        let r = await getLive(api, itemId, cursor.current, signal);
        // A different sitting than the one held: its numbering starts again, so read it from the start.
        const changed = cursor.current > 0 && (r.sitting?.id ?? null) !== sittingId.current;
        if (changed) r = await getLive(api, itemId, 0, signal);
        return { r, restart: changed };
      },
      LIVE_INTERVAL_MS,
      {
        onResult: ({ r, restart }) => {
          cursor.current = r.cursor;
          sittingId.current = r.sitting?.id ?? null;
          reportGoogle({ state: r.google.state, pendingWrites: r.pendingWrites, lastSuccessAt: r.google.lastSuccessAt });
          setPoll({ data: r, error: undefined, ok: true });
          setHeld((prev) => {
            const gone = new Set(r.hiddenIds);
            const byId = new Map<string, LiveQuestion>();
            for (const x of restart ? [] : prev.questions) byId.set(x.id, x);
            for (const x of r.questions) byId.set(x.id, x);
            const questions = [...byId.values()].filter((x) => !gone.has(x.id) && !hideLocal.current.has(x.id)).sort((a, b) => b.seq - a.seq);
            return { questions, count: r.count, open: r.open, sitting: r.sitting, loaded: true };
          });
        },
        onError: (error) => setPoll((s) => ({ data: s.data, error, ok: false })),
      },
    );
    poller.start();
    return () => poller.stop();
  }, [api, itemId, paused, generation, reportGoogle]);

  useReportPoll(poll);

  /** Start pressed: forget the old sitting's bubbles and read the new one from the start (US-029-AC1). */
  const reset = useCallback(() => {
    cursor.current = 0;
    sittingId.current = null;
    hideLocal.current = new Set();
    setHeld((h) => ({ ...EMPTY, loaded: h.loaded, open: true }));
    setGeneration((g) => g + 1);
  }, []);

  /** Poll again now (after Stop), keeping the cursor. */
  const refresh = useCallback(() => setGeneration((g) => g + 1), []);

  /** A bubble this laptop just hid: gone at once, and not brought back by a poll that was already on its way. */
  const dropQuestion = useCallback((id: string) => {
    hideLocal.current.add(id);
    setHeld((h) => ({ ...h, questions: h.questions.filter((x) => x.id !== id), count: Math.max(0, h.count - 1) }));
  }, []);

  return { ...held, ok: poll.ok, reset, refresh, dropQuestion };
}
