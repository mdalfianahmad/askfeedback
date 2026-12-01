// Test helpers for the event builder and event live screens: a stub relay that answers GET item (with the form),
// PUT form, and everything else through the class stub. Not production code.
import { eventQuestions } from '../../../../fixtures/index.ts';
import { classRelay, deferred, liveState, type LiveState } from '../class/class-test-utils.ts';
import { items, relayState, toApi, type RelayState } from '../home/home-test-utils.ts';
import { fireEvent, screen, within, act } from '@testing-library/react';
import { vi } from 'vitest';
import { FIXTURE_KEY, errorBody, renderApp, setupHarness, type FetchHandler, type FetchReply } from '../test/harness.tsx';

export { deferred, liveState };
export type { LiveState };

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

export function builderRelay(fs: FormState, live: LiveState = liveState({ open: false, sitting: null }), base: RelayState = relayState()): FetchHandler {
  const inner = classRelay(live, base);
  return async (req) => {
    const path = req.path.split('?')[0]!;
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
    if (m && event && m[2] === '/session/start' && req.method === 'POST') {
      fs.starts += 1;
      const held = fs.holdStart?.();
      if (held !== undefined) return held;
    }
    return inner(req);
  };
}

// ---- screen helpers (component tests) ----
/** Home → the event's card → its screen. Open events land on Event live, the others on the builder. */
export async function openEventCard(fs: FormState, opts: { item?: typeof EVENT; live?: LiveState; wait?: 'builder' | 'live' } = {}) {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const item = opts.item ?? EVENT;
  const live = opts.live ?? liveState({ open: false, sitting: null });
  const h = setupHarness({ stored: FIXTURE_KEY, fetch: builderRelay(fs, live), events: true });
  renderApp();
  const card = (await screen.findByText(item.name)).closest('[data-testid="item-card"]') as HTMLElement;
  fireEvent.click(within(card).getByRole('button', { name: /^Open/ }));
  if ((opts.wait ?? 'builder') === 'builder') {
    await screen.findByRole('textbox', { name: 'Form title' });
    await act(async () => {}); // passive effects (store subscriptions) flush before the first user event
  }
  return { h, live };
}

export const advance = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
export const puts = (h: ReturnType<typeof setupHarness>) => h.requests().filter((r) => r.method === 'PUT');
export const card = (n: number) => screen.getAllByTestId('question-card')[n - 1]!;
export const cards = () => screen.queryAllByTestId('question-card');
export const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
export const select = (n: number) => fireEvent.click(within(card(n)).getByRole('button', { name: /^\d+\./ }));
