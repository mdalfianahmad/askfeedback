import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FIXTURE_KEY, renderApp, setupHarness, teardownHarness } from '../test/harness.tsx';
import { CLASS, MIN, classRelay, deferred, liveState, q, sittingOne, type LiveState } from './class-test-utils.ts';

afterEach(teardownHarness);

async function openClass(live: LiveState = liveState(), opts: { fake?: boolean } = {}) {
  if (opts.fake !== false) vi.useFakeTimers({ shouldAdvanceTime: true });
  const h = setupHarness({ stored: FIXTURE_KEY, fetch: classRelay(live) });
  renderApp();
  const card = (await screen.findByText(CLASS.name)).closest('[data-testid="item-card"]') as HTMLElement;
  fireEvent.click(within(card).getByText('Open class'));
  await screen.findByRole('button', { name: /Show QR code/ });
  return h;
}
const tick = (ms = 2100) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const bubbles = () => screen.queryAllByTestId('bubble');
const bubbleTexts = () => bubbles().map((b) => b.querySelector('[data-testid="bubble-text"]')!.textContent);

describe('Start and Stop', () => {
  it('US-020-AC4: Start is green; while it runs it reads "Starting…" and is disabled; open it is "Stop session" outlined in brick with a pulsing "Receiving questions"', async () => {
    const live = liveState({ open: false, sitting: null });
    const gate = deferred<{ status: number; body: unknown }>();
    live.hold.start = () => {
      live.open = true;
      live.sitting = sittingOne;
      return gate.promise;
    };
    await openClass(live);
    const start = (await screen.findByRole('button', { name: 'Start session' })) as HTMLButtonElement;
    expect(start.style.background).toBe('rgb(20, 107, 58)');
    fireEvent.click(start);
    const busy = (await screen.findByRole('button', { name: 'Starting…' })) as HTMLButtonElement;
    expect(busy.disabled).toBe(true);
    await act(async () => gate.resolve({ status: 200, body: { sitting: sittingOne } }));
    const stop = (await screen.findByRole('button', { name: 'Stop session' })) as HTMLButtonElement;
    expect(stop.style.borderColor).toBe('rgb(121, 38, 25)');
    expect(['none', 'transparent']).toContain(stop.style.background);
    expect(screen.getByText('Receiving questions')).toBeTruthy();
    expect(document.querySelector('.pulse-dot')).toBeTruthy();
  });

  it('US-020-AC5: Start with no response brings the button back with the message; the next poll shows the true state', async () => {
    const live = liveState({ open: false, sitting: null });
    live.hold.start = () => {
      // The relay did start, but the answer never arrived.
      live.open = true;
      live.sitting = sittingOne;
      return 'network' as unknown as { status: number };
    };
    await openClass(live);
    fireEvent.click(await screen.findByRole('button', { name: 'Start session' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe("Couldn't start the session. Check the connection and try again.");
    const btn = screen.getByRole('button', { name: 'Start session' }) as HTMLButtonElement;
    expect(btn.disabled).toBe(false);
    await tick();
    expect(await screen.findByText('Receiving questions')).toBeTruthy();
  });

  it('US-022-AC5: while stopping the button reads "Stopping…"; afterwards the stopped banner shows', async () => {
    const live = liveState({ questions: [q(1)] });
    const gate = deferred<{ status: number; body: unknown }>();
    await openClass(live);
    await screen.findByText('Question 1');
    live.hold.stop = () => gate.promise;
    fireEvent.click(await screen.findByRole('button', { name: 'Stop session' }));
    const busy = (await screen.findByRole('button', { name: 'Stopping…' })) as HTMLButtonElement;
    expect(busy.disabled).toBe(true);
    live.open = false;
    live.sitting = { ...sittingOne, stoppedAt: sittingOne.startedAt + 60 * MIN, stopReason: 'host' };
    await act(async () => gate.resolve({ status: 200, body: {} }));
    expect(await screen.findByText(/Session stopped\. Phones that scan the QR code see/)).toBeTruthy();
  });

  it('US-023-AC3: a Start that returns an already-open sitting shows the open state with that sitting\'s bubbles and no error', async () => {
    // This laptop shows a stopped screen (stale); another laptop already started a new sitting with 2 questions.
    const live = liveState({ open: false, sitting: { ...sittingOne, stoppedAt: sittingOne.startedAt + MIN, stopReason: 'host' }, questions: [q(1, 'old')] });
    await openClass(live);
    await screen.findByText('old');
    const other = live.nextSitting;
    live.hold.live = () => undefined;
    // The relay state moves on without this laptop polling yet: Start answers with the existing open sitting.
    live.open = true;
    live.sitting = other;
    live.questions = [q(1, 'from the other laptop'), q(2, 'second one')];
    fireEvent.click(await screen.findByRole('button', { name: 'Start session' }));
    await screen.findByText('second one');
    expect(bubbleTexts()).toEqual(['second one', 'from the other laptop']);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: 'Stop session' })).toBeTruthy();
  });

  it('US-077-AC2: with no connection to the server Start and Stop are disabled with "Needs a connection to the server."', async () => {
    const live = liveState({ open: false, sitting: null });
    await openClass(live);
    const start = (await screen.findByRole('button', { name: 'Start session' })) as HTMLButtonElement;
    expect(start.disabled).toBe(false);
    live.hold.live = () => 'network' as unknown as { status: number };
    await tick(2100);
    await waitFor(() => expect((screen.getByRole('button', { name: 'Start session' }) as HTMLButtonElement).disabled).toBe(true));
    expect(screen.getByRole('button', { name: 'Start session' }).getAttribute('title')).toBe('Needs a connection to the server.');
    live.open = true;
    live.sitting = sittingOne;
    live.hold.live = undefined;
    await tick(15_100);
    const stop = (await screen.findByRole('button', { name: 'Stop session' })) as HTMLButtonElement;
    expect(stop.disabled).toBe(false);
    live.hold.live = () => 'network' as unknown as { status: number };
    await tick(2100);
    await waitFor(() => expect((screen.getByRole('button', { name: 'Stop session' }) as HTMLButtonElement).disabled).toBe(true));
    expect(screen.getByRole('button', { name: 'Stop session' }).getAttribute('title')).toBe('Needs a connection to the server.');
  });
});

describe('Bubbles', () => {
  const sevenOpen = () => liveState({ questions: [1, 2, 3, 4, 5, 6, 7].map((n) => q(n, `Question ${n}`)) });

  it('US-027-AC2: newest first; the newest has a 2 px #6B0A0C border and "NEW", the others 1 px #DDD0BB; each shows text and "7:48 pm"', async () => {
    const live = liveState({ questions: [q(1), q(18, 'Newest question')] });
    await openClass(live);
    await screen.findByText('Newest question');
    const [first, second] = bubbles();
    expect(first!.style.border).toBe('2px solid rgb(107, 10, 12)');
    expect(within(first!).getByText('NEW')).toBeTruthy();
    expect(within(first!).getByText('7:48 pm')).toBeTruthy();
    expect(second!.style.border).toBe('1px solid rgb(221, 208, 187)');
    expect(within(second!).queryByText('NEW')).toBeNull();
    expect(within(second!).getByText('7:31 pm')).toBeTruthy();
    expect(bubbleTexts()).toEqual(['Newest question', 'Question 1']);
  });

  it('US-027-AC3: a poll with 3 new questions puts all 3 on top in order and highlights only the newest of them', async () => {
    const live = liveState({ questions: [q(1), q(2)] });
    await openClass(live);
    await screen.findByText('Question 2');
    live.questions.push(q(3), q(4), q(5));
    await tick();
    await screen.findByText('Question 5');
    expect(bubbleTexts()).toEqual(['Question 5', 'Question 4', 'Question 3', 'Question 2', 'Question 1']);
    expect(screen.getAllByText('NEW')).toHaveLength(1);
    expect(within(bubbles()[0]!).getByText('NEW')).toBeTruthy();
    expect(live.afters.slice(0, 2)).toEqual([0, 2]);
  });

  it('US-027-AC4: HTML in a question shows as characters', async () => {
    await openClass(liveState({ questions: [q(1, '<b>hi</b>')] }));
    const t = await screen.findByText('<b>hi</b>');
    expect(t.textContent).toBe('<b>hi</b>');
    expect(t.querySelector('b')).toBeNull();
  });

  it('US-076-AC2: a bubble with <img src=x onerror=alert(1)> renders the characters and creates no element', async () => {
    const evil = '<img src=x onerror=alert(1)>';
    await openClass(liveState({ questions: [q(1, evil)] }));
    const t = await screen.findByText(evil);
    expect(t.textContent).toBe(evil);
    expect(document.querySelector('img')).toBeNull();
    expect(t.children).toHaveLength(0);
  });

  it('US-027-AC5: a 300-character question without spaces is allowed to wrap inside a bubble of at most 400 px (structure; real layout is in e2e)', async () => {
    await openClass(liveState({ questions: [q(1, 'x'.repeat(300))] }));
    const b = (await screen.findAllByTestId('bubble'))[0]!;
    expect(b.style.maxWidth).toBe('400px');
    expect(b.querySelector<HTMLElement>('[data-testid="bubble-text"]')!.style.overflowWrap).toBe('anywhere');
  });

  it('US-027-AC6: empty states for an open class and a class that never ran', async () => {
    await openClass(liveState({ questions: [] }));
    expect(await screen.findByText('Waiting for the first question. Show the QR code so people can scan it.')).toBeTruthy();
    teardownHarness();
    await openClass(liveState({ open: false, sitting: null }));
    expect(await screen.findByText('No questions yet. Press Start session, then show the QR code.')).toBeTruthy();
  });

  it('US-028-AC2: the counter shows the count with "questions this sitting", or "question this sitting" for 1', async () => {
    const live = liveState({ questions: [q(1)] });
    await openClass(live);
    await screen.findByText('Question 1');
    const counter = screen.getByTestId('counter');
    expect(counter.textContent).toBe('1question this sitting');
    live.questions.push(q(2), q(3));
    await tick();
    await waitFor(() => expect(screen.getByTestId('counter').textContent).toBe('3questions this sitting'));
  });

  it('US-028-AC3: after a new Start (on another laptop) the counter shows 0 within one poll and the old bubbles are gone', async () => {
    const live = sevenOpen();
    await openClass(live);
    await screen.findByText('Question 7');
    expect(screen.getByTestId('counter').textContent).toBe('7questions this sitting');
    live.open = true;
    live.sitting = live.nextSitting;
    live.questions = [];
    await tick();
    await waitFor(() => expect(screen.getByTestId('counter').textContent).toBe('0questions this sitting'));
    expect(bubbles()).toHaveLength(0);
    // The new sitting is fetched from the start, not from the old cursor.
    expect(live.afters.at(-1)).toBe(0);
    live.questions = [q(1, 'fresh')];
    await tick();
    expect(await screen.findByText('fresh')).toBeTruthy();
  });

  it('US-029-AC1: pressing Start clears the bubbles before the first poll of the new sitting returns', async () => {
    const live = liveState({ open: false, sitting: { ...sittingOne, stoppedAt: sittingOne.startedAt + MIN, stopReason: 'host' }, questions: [q(1, 'last week')] });
    await openClass(live);
    await screen.findByText('last week');
    // The live feed is held back from before the press, so only Start itself can have emptied the screen.
    const gate = deferred<{ status: number; body: unknown }>();
    live.hold.live = () => gate.promise;
    fireEvent.click(await screen.findByRole('button', { name: 'Start session' }));
    await screen.findByRole('button', { name: 'Stop session' });
    expect(screen.queryByText('last week')).toBeNull();
    expect(bubbles()).toHaveLength(0);
    expect(screen.getByTestId('counter').textContent).toBe('0questions this sitting');
    await act(async () => gate.resolve({ status: 200, body: { open: true, sitting: live.sitting, count: 0, lastAt: null, questions: [], hiddenIds: [], cursor: 0, pendingWrites: 0, google: live.google } }));
  });

  it('US-029-AC2: the subtitle carries the sitting\'s date and start time; never run: "Not started yet."', async () => {
    await openClass(liveState());
    expect(await screen.findByText("Tue 1 Dec 2026. Started 7:30 pm. A fresh screen each sitting. Every question is also logged to this class's spreadsheet.")).toBeTruthy();
    teardownHarness();
    await openClass(liveState({ open: false, sitting: null }));
    expect(await screen.findByText('Not started yet.')).toBeTruthy();
  });

  it('US-029-AC3: stopped shows "Stopped" in brick, the board banner, and the last sitting\'s bubbles', async () => {
    const live = liveState({ open: false, sitting: { ...sittingOne, stoppedAt: sittingOne.startedAt + 30 * MIN, stopReason: 'host' }, questions: [q(1, 'kept'), q(2, 'also kept')] });
    await openClass(live);
    const status = await screen.findByText('Stopped');
    expect(status.style.color).toBe('rgb(121, 38, 25)');
    const banner = screen.getByText(/Session stopped\./).closest('[role="status"]')!;
    expect(banner.textContent).toBe('Session stopped. Phones that scan the QR code see “Not open right now”. Questions already received stay here and in the spreadsheet.');
    expect(bubbleTexts()).toEqual(['also kept', 'kept']);
  });

  it('US-024-AC4: a sitting stopped with reason "auto" shows "This session stopped automatically after 12 hours."', async () => {
    const live = liveState({ open: false, sitting: { ...sittingOne, stoppedAt: sittingOne.startedAt + 12 * 60 * MIN, stopReason: 'auto' } });
    await openClass(live);
    expect(await screen.findByText('This session stopped automatically after 12 hours.')).toBeTruthy();
    expect(screen.queryByText(/^Session stopped\./)).toBeNull();
  });
});

describe('Hide', () => {
  it('US-030-AC1: every bubble has a Hide button labelled "Hide this question"', async () => {
    await openClass(liveState({ questions: [q(1), q(2)] }));
    await screen.findByText('Question 2');
    const hides = screen.getAllByRole('button', { name: 'Hide this question' });
    expect(hides).toHaveLength(2);
    for (const [i, b] of bubbles().entries()) expect(b.contains(hides[i]!)).toBe(true);
  });

  it('US-030-AC2: Hide asks first; Cancel changes nothing; confirming calls the hide route and removes the bubble', async () => {
    const live = liveState({ questions: [q(1, 'spam'), q(2, 'keep me')] });
    await openClass(live);
    await screen.findByText('keep me');
    const spamBubble = bubbles().find((b) => b.textContent!.includes('spam'))!;
    fireEvent.click(within(spamBubble).getByRole('button', { name: 'Hide this question' }));
    expect(screen.getByText('Hide this question from the screen? It stays in the spreadsheet.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(live.calls.filter((c) => c.includes('/hide'))).toEqual([]);
    expect(screen.getByText('spam')).toBeTruthy();
    fireEvent.click(within(spamBubble).getByRole('button', { name: 'Hide this question' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
    await waitFor(() => expect(screen.queryByText('spam')).toBeNull());
    expect(live.calls.filter((c) => c.includes('/hide'))).toEqual(['POST /api/items/it_aaaaaaaaaaaaaaaaaaa1/questions/qq_1/hide']);
    expect(screen.getByText('keep me')).toBeTruthy();
  });

  it('US-030-AC3: a question hidden on another laptop leaves this screen within one poll', async () => {
    const live = liveState({ questions: [q(1, 'rude'), q(2, 'fine')] });
    await openClass(live);
    await screen.findByText('rude');
    live.hidden.add('qq_1');
    await tick();
    await waitFor(() => expect(screen.queryByText('rude')).toBeNull());
    expect(screen.getByText('fine')).toBeTruthy();
    expect(screen.getByTestId('counter').textContent).toBe('1question this sitting');
  });
});

describe('Google state from the live feed', () => {
  it('US-078-AC1: the class screen reports a degraded Google state from its own polls, with the waiting-writes count', async () => {
    const live = liveState({ google: { state: 'degraded', lastError: 'x', lastSuccessAt: null }, pendingWrites: 3 });
    // The Home status call says everything is fine; only the live feed says otherwise.
    await openClass(live);
    expect(await screen.findByText("Google Sheets isn't accepting answers right now. 3 answers are saved on the server and will be written automatically.")).toBeTruthy();
  });

  it('US-078-AC2: needs_reconnect from the live feed shows the reconnect banner, and it goes away when the feed says ok', async () => {
    const live = liveState({ google: { state: 'needs_reconnect', lastError: 'x', lastSuccessAt: null }, pendingWrites: 1 });
    await openClass(live);
    expect(await screen.findByText(/Google access has stopped working\. 1 answer is saved on the server/)).toBeTruthy();
    live.google = { state: 'ok', lastError: null, lastSuccessAt: null };
    live.pendingWrites = 0;
    await tick();
    await waitFor(() => expect(screen.queryByText(/Google access has stopped working/)).toBeNull());
  });
});

