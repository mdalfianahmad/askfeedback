// Test helpers for the event builder and event live screens: a stub relay that answers GET item (with the form),
// PUT form, and everything else through the class stub. Not production code.
import { eventQuestions } from '../../../../fixtures/index.ts';
import { MIN, deferred, sittingOne, type TSitting } from '../class/class-test-utils.ts';
import { TEST_NOW } from '../../../../fixtures/index.ts';
import { items, relay, relayState, toApi, type RelayState } from '../home/home-test-utils.ts';
import { fireEvent, screen, within, act } from '@testing-library/react';
import { vi } from 'vitest';
import { FIXTURE_KEY, errorBody, renderApp, setupHarness, type FetchHandler, type FetchReply } from '../test/harness.tsx';

export { deferred, MIN, TEST_NOW, sittingOne };

/** Open House 2026: an event with one past sitting. */
export const EVENT = items[4]!;
/** Volunteer Training Day: an event that never ran. */
export const NEW_EVENT = items[5]!;
/** Annual Community Dinner: an open event (lands on Event live). */
export const OPEN_EVENT = items[3]!;

export interface TQ {
  id: string;
  text: string;
  type: 'short' | 'paragraph' | 'multiple_choice' | 'checkboxes';
  required: boolean;
  options: string[];
}
export interface TForm {
  title: string;
  description: string;
  version: number;
  questions: TQ[];
}

export interface FormState {
  form: TForm;
  /** The item status the relay reports. */
  open: boolean;
  sittingsCount: number;
  /** Every PUT body, in order. */
  puts: Array<{ title: string; description: string; version: number; questions: Array<Omit<TQ, 'id'> & { id?: string }> }>;
  /** Replaces the answer of the next PUT(s): return undefined to answer normally. */
  holdPut?: () => Promise<FetchReply> | FetchReply | undefined;
  /** Replaces the answer of Start. */
  holdStart?: () => Promise<FetchReply> | FetchReply | undefined;
  starts: number;
  /** Another computer's change: applied before the next request is answered. */
  gets: number;
}

export const tq = (n: number, over: Partial<TQ> = {}): TQ => ({ id: `fq_test${n}`, text: `Question ${n}`, type: 'short', required: false, options: [], ...over });

export function formState(over: Partial<FormState> = {}, item = EVENT): FormState {
  return {
    form: { title: item.name, description: '', version: 1, questions: eventQuestions.map((q) => ({ ...q, options: [...q.options] })) },
    open: false,
    sittingsCount: item.sittingsCount,
    puts: [],
    starts: 0,
    gets: 0,
    ...over,
  };
}

/** What the event live feed answers (an event has a count and a last time, never any answers). */
export interface EventLiveState {
  open: boolean;
  sitting: TSitting | null;
  count: number;
  lastAt: number | null;
  google: { state: string; lastError: string | null; lastSuccessAt: string | null };
  pendingWrites: number;
  /** Extra fields the relay must never send; the screen must still not show them. */
  extra: Record<string, unknown>;
  /** Answers every request with a network failure. */
  offline: boolean;
  /** The sitting a Start opens. */
  nextSitting: TSitting;
  /** Request log of live/start/stop. */
  calls: string[];
  /** Replaces the answer of Stop. */
  holdStop?: () => Promise<FetchReply> | FetchReply | undefined;
}

export const liveOpen = (over: Partial<EventLiveState> = {}): EventLiveState => ({
  open: true,
  sitting: sittingOne,
  count: 38,
  lastAt: TEST_NOW + 18 * MIN, // 7:48 pm
  google: { state: 'fake', lastError: null, lastSuccessAt: null },
  pendingWrites: 0,
  extra: {},
  offline: false,
  nextSitting: { ...sittingOne, id: 'st_aaaaaaaaaaaaaaaaaaa2', startedAt: TEST_NOW + 60 * MIN },
  calls: [],
  ...over,
});
export const liveStopped = (over: Partial<EventLiveState> = {}): EventLiveState =>
  liveOpen({ open: false, sitting: { ...sittingOne, stoppedAt: TEST_NOW + 40 * MIN, stopReason: 'host' }, ...over });
export const liveNever = (): EventLiveState => liveOpen({ open: false, sitting: null, count: 0, lastAt: null });

export function builderRelay(fs: FormState, ev: EventLiveState = liveNever(), base: RelayState = relayState()): FetchHandler {
  const inner = relay(base);
  return async (req) => {
    if (ev.offline) return 'network';
    const path = req.path.split('?')[0]!;
    const live = /^\/api\/items\/([^/]+)\/(live|session\/start|session\/stop)$/.exec(path);
    if (live && [EVENT.id, NEW_EVENT.id, OPEN_EVENT.id].includes(live[1]!)) {
      ev.calls.push(`${req.method} ${path}`);
      if (live[2] === 'live') {
        return {
          status: 200,
          body: {
            open: ev.open,
            sitting: ev.sitting,
            count: ev.count,
            lastAt: ev.lastAt,
            questions: [],
            hiddenIds: [],
            cursor: 0,
            pendingWrites: ev.pendingWrites,
            google: ev.google,
            ...ev.extra,
          },
        };
      }
      if (live[2] === 'session/start') {
        fs.starts += 1;
        const held = fs.holdStart?.();
        if (held !== undefined) return held;
        if (!ev.open) {
          ev.open = true;
          ev.sitting = ev.nextSitting;
          ev.count = 0;
          ev.lastAt = null;
        }
        return { status: 200, body: { sitting: ev.sitting } };
      }
      const held = ev.holdStop?.();
      if (held !== undefined) return held;
      if (ev.open && ev.sitting) ev.sitting = { ...ev.sitting, stoppedAt: TEST_NOW + 90 * MIN, stopReason: 'host' };
      ev.open = false;
      return { status: 200, body: {} };
    }
    const m = /^\/api\/items\/([^/]+)(\/form|\/session\/start)?$/.exec(path);
    const event = m && [EVENT.id, NEW_EVENT.id, OPEN_EVENT.id].includes(m[1]!);
    if (m && event && !m[2] && req.method === 'GET') {
      fs.gets += 1;
      const item = [EVENT, NEW_EVENT, OPEN_EVENT].find((i) => i.id === m[1])!;
      return {
        status: 200,
        body: toApi(item, { status: fs.open ? 'open' : 'not_open', sittingsCount: fs.sittingsCount, questionCount: fs.form.questions.length, form: fs.form }),
      };
    }
    if (m && event && m[2] === '/form' && req.method === 'PUT') {
      const held = fs.holdPut?.();
      if (held !== undefined) return held;
      const body = req.body as FormState['puts'][number];
      fs.puts.push(body);
      if (fs.open) return { status: 409, body: errorBody('SESSION_OPEN', 'Stop the session first.') };
      if (body.version !== fs.form.version) return { status: 409, body: { error: { code: 'FORM_STALE', message: 'These questions were changed on another computer.', detail: fs.form } } };
      fs.form = {
        title: body.title,
        description: body.description,
        version: body.version + 1,
        questions: body.questions.map((q, i) => ({ ...q, id: q.id ?? `fq_new${fs.form.version}_${i}` })),
      };
      return { status: 200, body: { version: fs.form.version } };
    }
    return inner(req);
  };
}

// ---- screen helpers (component tests) ----
/** Home → the event's card → its screen. Open events land on Event live, the others on the builder. */
export async function openEventCard(fs: FormState, opts: { item?: typeof EVENT; ev?: EventLiveState; wait?: 'builder' | 'live' } = {}) {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const item = opts.item ?? EVENT;
  const ev = opts.ev ?? liveNever();
  const h = setupHarness({ stored: FIXTURE_KEY, fetch: builderRelay(fs, ev), events: true });
  renderApp();
  const card = (await screen.findByText(item.name)).closest('[data-testid="item-card"]') as HTMLElement;
  fireEvent.click(within(card).getByRole('button', { name: /^Open/ }));
  if (opts.wait === 'live') await screen.findByRole('button', { name: /Show QR code/ });
  else {
    await screen.findByRole('textbox', { name: 'Form title' });
    await act(async () => {}); // passive effects (store subscriptions) flush before the first user event
  }
  return { h, ev };
}

export const advance = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
export const puts = (h: ReturnType<typeof setupHarness>) => h.requests().filter((r) => r.method === 'PUT');
export const card = (n: number) => screen.getAllByTestId('question-card')[n - 1]!;
export const cards = () => screen.queryAllByTestId('question-card');
export const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
export const select = (n: number) => fireEvent.click(within(card(n)).getByRole('button', { name: /^\d+\./ }));
