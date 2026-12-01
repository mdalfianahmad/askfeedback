import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { activePollerCount } from '../api/poller.ts';
import { ConnectivityProvider } from '../banners/Connectivity.tsx';
import { SessionProvider, useSession } from '../session/Session.tsx';
import { FIXTURE_KEY, setupHarness, teardownHarness } from '../test/harness.tsx';
import { CLASS, MIN, classRelay, liveState, q } from './class-test-utils.ts';
import { useClassLive } from './useClassLive.ts';

afterEach(teardownHarness);

let api: { reset: () => void } | null = null;
function Probe({ paused }: { paused: boolean }) {
  const { key } = useSession();
  if (!key) return null;
  return <Inner paused={paused} />;
}
function Inner({ paused }: { paused: boolean }) {
  const live = useClassLive(CLASS.id, { paused });
  api = live;
  return (
    <div>
      <ol data-testid="list">
        {live.questions.map((x) => (
          <li key={x.id}>{x.text}</li>
        ))}
      </ol>
      <span data-testid="count">{live.count}</span>
    </div>
  );
}
const mount = (paused: boolean) => (
  <SessionProvider>
    <ConnectivityProvider>
      <Probe paused={paused} />
    </ConnectivityProvider>
  </SessionProvider>
);
const texts = () => [...screen.getByTestId('list').querySelectorAll('li')].map((l) => l.textContent);
const tick = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

describe('useClassLive', () => {
  it('US-026-AC2: pausing the poller for 30 minutes and resuming fetches with the saved cursor and renders what was received meanwhile, newest first, no duplicates', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const live = liveState({ questions: [q(1), q(2), q(3)] });
    setupHarness({ stored: FIXTURE_KEY, fetch: classRelay(live) });
    const view = render(mount(false));
    await tick(100);
    expect(texts()).toEqual(['Question 3', 'Question 2', 'Question 1']);
    expect(live.afters).toEqual([0]);
    view.rerender(mount(true));
    await tick(0);
    const callsBefore = live.calls.length;
    live.questions.push(q(4), q(5), q(6));
    await tick(30 * MIN);
    expect(live.calls.length).toBe(callsBefore); // nothing is fetched while paused
    view.rerender(mount(false));
    await tick(100);
    expect(live.afters).toEqual([0, 3]); // the saved cursor, not 0
    expect(texts()).toEqual(['Question 6', 'Question 5', 'Question 4', 'Question 3', 'Question 2', 'Question 1']);
    expect(screen.getByTestId('count').textContent).toBe('6');
  });

  it('US-026-AC2: a repeated answer (same ids) never duplicates a bubble', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const live = liveState({ questions: [q(1), q(2)] });
    const h = classRelay(live);
    // The relay re-sends question 2 although the cursor has passed it.
    setupHarness({
      stored: FIXTURE_KEY,
      fetch: async (req) => {
        const r = await h(req);
        const body = typeof r === 'object' ? (r.body as { questions: unknown[] } | undefined) : undefined;
        if (req.path.includes('/live') && body && body.questions.length === 0) body.questions = [q(2)];
        return r;
      },
    });
    render(mount(false));
    await tick(100);
    await tick(2100);
    await tick(2100);
    expect(texts()).toEqual(['Question 2', 'Question 1']);
  });

  it('US-026-AC3: opening a class whose sitting is open shows all of that sitting\'s visible questions', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const live = liveState({ questions: Array.from({ length: 40 }, (_, i) => q(i + 1)) });
    live.hidden.add('qq_7');
    setupHarness({ stored: FIXTURE_KEY, fetch: classRelay(live) });
    render(mount(false));
    await tick(100);
    expect(texts()).toHaveLength(39);
    expect(texts()[0]).toBe('Question 40');
    expect(texts()).not.toContain('Question 7');
  });

  it('SC-10: one live poller per screen: resets and repeated renders never start a second one', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const live = liveState({ questions: [q(1)] });
    setupHarness({ stored: FIXTURE_KEY, fetch: classRelay(live) });
    const view = render(mount(false));
    await tick(100);
    const base = activePollerCount();
    act(() => api!.reset());
    act(() => api!.reset());
    view.rerender(mount(false));
    await tick(100);
    expect(activePollerCount()).toBe(base);
    const before = live.calls.filter((c) => c.endsWith('/live')).length;
    await tick(2100);
    expect(live.calls.filter((c) => c.endsWith('/live')).length - before).toBe(1);
  });
});
