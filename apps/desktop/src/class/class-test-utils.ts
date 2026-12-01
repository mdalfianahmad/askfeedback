// Test helpers for the class screen: a stub relay that answers the live feed, Start, Stop and Hide on top of the Home
// stub (items, status). Not production code.
import { TEST_NOW } from '../../../../fixtures/index.ts';
import { relay, relayState, items, type RelayState } from '../home/home-test-utils.ts';
import { errorBody, type FetchHandler, type FetchReply } from '../test/harness.tsx';

export const CLASS = items[0]!;
export const MIN = 60_000;

export interface TQuestion {
  id: string;
  seq: number;
  text: string;
  receivedAt: number;
}

export interface TSitting {
  id: string;
  startedAt: number;
  stoppedAt: number | null;
  stopReason: 'host' | 'auto' | null;
  tabTitle: string;
}

export const sittingOne: TSitting = { id: 'st_aaaaaaaaaaaaaaaaaaa1', startedAt: TEST_NOW, stoppedAt: null, stopReason: null, tabTitle: '1 Dec 2026' };

/** Question n received n minutes after the sitting started (7:30 pm + n). */
export const q = (seq: number, text = `Question ${seq}`, id = `qq_${seq}`): TQuestion => ({ id, seq, text, receivedAt: TEST_NOW + seq * MIN });

export interface LiveState {
  open: boolean;
  sitting: TSitting | null;
  questions: TQuestion[];
  hidden: Set<string>;
  google: { state: string; lastError: string | null; lastSuccessAt: string | null };
  pendingWrites: number;
  /** Every live request's `after` value, in order. */
  afters: number[];
  calls: string[];
  /** Replaces the reply of a route (by "METHOD /path-suffix") with a promise or a fixed reply. */
  hold: Partial<Record<'live' | 'start' | 'stop' | 'hide', () => Promise<FetchReply> | FetchReply | undefined>>;
  /** A new sitting opened by Start. */
  nextSitting: TSitting;
}

export function liveState(over: Partial<LiveState> = {}): LiveState {
  return {
    open: true,
    sitting: sittingOne,
    questions: [],
    hidden: new Set(),
    google: { state: 'fake', lastError: null, lastSuccessAt: null },
    pendingWrites: 0,
    afters: [],
    calls: [],
    hold: {},
    nextSitting: { ...sittingOne, id: 'st_aaaaaaaaaaaaaaaaaaa2', startedAt: TEST_NOW + 60 * MIN },
    ...over,
  };
}

export function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

export function classRelay(live: LiveState, base: RelayState = relayState()): FetchHandler {
  const inner = relay(base);
  return async (req) => {
    const path = req.path.split('?')[0]!;
    const m = /^\/api\/items\/([^/]+)\/(live|session\/start|session\/stop|questions\/([^/]+)\/hide)$/.exec(path);
    if (!m) return inner(req);
    const [, , what, qid] = m;
    const key = what === 'live' ? 'live' : what === 'session/start' ? 'start' : what === 'session/stop' ? 'stop' : 'hide';
    live.calls.push(`${req.method} ${path}`);
    const held = live.hold[key]?.();
    if (held !== undefined) return held;
    if (key === 'live') {
      const after = Number(new URLSearchParams(req.path.split('?')[1] ?? '').get('after') ?? '0');
      live.afters.push(after);
      const visible = live.questions.filter((x) => !live.hidden.has(x.id));
      const fresh = visible.filter((x) => x.seq > after).sort((a, b) => a.seq - b.seq);
      return {
        status: 200,
        body: {
          open: live.open,
          sitting: live.sitting,
          count: visible.length,
          lastAt: visible.length ? Math.max(...visible.map((x) => x.receivedAt)) : null,
          questions: fresh,
          hiddenIds: [...live.hidden],
          cursor: fresh.length ? fresh[fresh.length - 1]!.seq : after,
          pendingWrites: live.pendingWrites,
          google: live.google,
        },
      };
    }
    if (key === 'start') {
      if (!live.open) {
        live.open = true;
        live.sitting = live.nextSitting;
        live.questions = [];
        live.hidden = new Set();
      }
      return { status: 200, body: { sitting: live.sitting } };
    }
    if (key === 'stop') {
      if (live.open && live.sitting) live.sitting = { ...live.sitting, stoppedAt: TEST_NOW + 90 * MIN, stopReason: 'host' };
      live.open = false;
      return { status: 200, body: {} };
    }
    if (!live.questions.some((x) => x.id === qid)) return { status: 404, body: errorBody('NOT_FOUND', 'Not found.') };
    live.hidden.add(qid!);
    return { status: 200, body: { id: qid, hidden: true } };
  };
}
