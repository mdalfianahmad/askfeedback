import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { googleStatus, items, relay, relayState, toApi } from '../home/home-test-utils.ts';
import { FIXTURE_KEY, renderApp, setupHarness, teardownHarness, type FetchReply } from '../test/harness.tsx';

afterEach(teardownHarness);

const CANT_REACH = /^Can't reach the server\. Retrying…/;
const NEEDS = 'Needs a connection to the server.';
const itemCalls = (h: ReturnType<typeof setupHarness>) => h.requests().filter((r) => r.path === '/api/items' && r.method === 'GET').length;

async function homeThenDown(state = relayState()) {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-12-01T11:48:00Z')); // 7:48 pm SGT
  const h = setupHarness({ stored: FIXTURE_KEY, fetch: relay(state) });
  renderApp();
  await screen.findByText(items[0]!.name);
  expect(screen.queryByText(CANT_REACH)).toBeNull();
  return { h, state };
}
const down = (state: ReturnType<typeof relayState>) => {
  state.before = () => 'network' as FetchReply;
};
const banner = () => screen.getByText(CANT_REACH).closest('[data-banner]') as HTMLElement;

describe('US-077 relay unreachable', () => {
  it('US-077-AC1: after a failed poll a brick banner shows the message, the last-updated time in SGT and a Details toggle with the reason', async () => {
    const { state } = await homeThenDown();
    vi.setSystemTime(new Date('2026-12-01T11:52:00Z'));
    down(state);
    await act(() => vi.advanceTimersByTimeAsync(10_500));
    const b = await screen.findByText("Can't reach the server. Retrying… Last updated 7:48 pm.");
    expect(b.closest('[data-banner]')!.getAttribute('data-banner')).toBe('brick');
    expect(screen.queryByText(/^Error: .* from localhost:8787$/)).toBeNull();
    fireEvent.click(within(banner()).getByRole('button', { name: 'Details' }));
    expect(screen.getByText('Error: Failed to fetch from localhost:8787')).toBeTruthy();
    fireEvent.click(within(banner()).getByRole('button', { name: 'Details' }));
    expect(screen.queryByText(/^Error: /)).toBeNull();
  });

  it('US-077-AC2: the last data stays; New, Rename, Archive, Delete and Rotate key are disabled with the needs-a-connection text', async () => {
    const { state } = await homeThenDown();
    down(state);
    await act(() => vi.advanceTimersByTimeAsync(10_500));
    await screen.findByText(CANT_REACH);
    expect(screen.getAllByTestId('item-card')).toHaveLength(6);
    const newBtn = screen.getByRole('button', { name: 'New' }) as HTMLButtonElement;
    expect(newBtn.disabled).toBe(true);
    expect(newBtn.title).toBe(NEEDS);
    // Settings: Rotate key.
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    await screen.findByRole('heading', { name: 'Settings' });
    const rotate = screen.getByRole('button', { name: 'Rotate key' }) as HTMLButtonElement;
    await waitFor(() => expect(screen.getAllByText(NEEDS).length).toBeGreaterThan(0));
    expect(rotate.disabled).toBe(true);
  });

  it('US-077-AC2: on an item screen Rename, Archive and Delete are disabled with the text', async () => {
    const state = relayState();
    const { h: _h } = await homeThenDown(state);
    fireEvent.click(within(screen.getByText('Business Law, Thursday').closest('[data-testid="item-card"]') as HTMLElement).getByRole('button', { name: /^Open/ }));
    await screen.findByRole('heading', { name: 'Business Law, Thursday' });
    await waitFor(() => expect((screen.getByRole('button', { name: 'More' }) as HTMLButtonElement).disabled).toBe(false));
    down(state);
    await act(() => vi.advanceTimersByTimeAsync(10_500));
    await screen.findByText(CANT_REACH);
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    for (const n of ['Rename', 'Archive', 'Delete']) {
      const m = screen.getByRole('menuitem', { name: new RegExp(`^${n}`) }) as HTMLButtonElement;
      expect(m.disabled, n).toBe(true);
      expect(m.title, n).toBe(NEEDS);
    }
  });

  it('US-077-AC3: on the next successful poll the banner disappears, controls come back and data refreshes', async () => {
    const { state } = await homeThenDown();
    down(state);
    await act(() => vi.advanceTimersByTimeAsync(10_500));
    await screen.findByText(CANT_REACH);
    state.before = undefined;
    state.items = state.items.filter((i) => i.name !== 'Open House 2026');
    await act(() => vi.advanceTimersByTimeAsync(2_500));
    await waitFor(() => expect(screen.queryByText(CANT_REACH)).toBeNull());
    expect(screen.queryByText('Open House 2026')).toBeNull();
    expect((screen.getByRole('button', { name: 'New' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('US-077-AC4: retries happen after 2, 4, 8, 15 and 15 seconds', async () => {
    const { h, state } = await homeThenDown();
    down(state);
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    const base = itemCalls(h); // the poll at t=10 s has just failed
    let t = 0;
    for (const wait of [2_000, 4_000, 8_000, 15_000, 15_000]) {
      await act(() => vi.advanceTimersByTimeAsync(wait - 100));
      expect(itemCalls(h), `just before ${wait} ms`).toBe(base + t);
      await act(() => vi.advanceTimersByTimeAsync(100));
      t += 1;
      expect(itemCalls(h), `at ${wait} ms`).toBe(base + t);
      await act(() => vi.advanceTimersByTimeAsync(0));
    }
  });
});

describe('US-078 Google banners', () => {
  const amber = () => document.querySelector('[data-banner="amber"]') as HTMLElement | null;
  async function withGoogle(status: ReturnType<typeof googleStatus>) {
    const state = relayState({ status });
    setupHarness({ stored: FIXTURE_KEY, fetch: relay(state) });
    renderApp();
    await screen.findByText(items[0]!.name);
    return state;
  }

  it('US-078-AC1: state degraded shows the amber banner with the waiting count', async () => {
    await withGoogle(googleStatus('degraded', 7));
    await waitFor(() => expect(amber()?.textContent).toContain("Google Sheets isn't accepting answers right now. 7 answers are saved on the server and will be written automatically."));
  });

  it('US-078-AC2: state needs_reconnect shows the amber reconnect banner', async () => {
    await withGoogle(googleStatus('needs_reconnect', 3));
    await waitFor(() =>
      expect(amber()?.textContent).toContain('Google access has stopped working. 3 answers are saved on the server. Ask the app owner to reconnect Google (setup guide, part F).'),
    );
  });

  it('US-078-AC5: the Google banner disappears when state is ok and pendingWrites is 0', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const state = await withGoogle(googleStatus('degraded', 2));
    await waitFor(() => expect(amber()).not.toBeNull());
    state.status = googleStatus('ok', 0);
    await act(() => vi.advanceTimersByTimeAsync(10_500));
    await waitFor(() => expect(amber()).toBeNull());
  });

  it('US-078-AC3: an item whose spreadsheet is missing shows the not-found text on its screen', async () => {
    const state = relayState({ items: items.map((i, n) => toApi(i, n === 1 ? { spreadsheetState: 'missing' } : {})) });
    setupHarness({ stored: FIXTURE_KEY, fetch: relay(state) });
    renderApp();
    const card = (await screen.findByText('Business Law, Thursday')).closest('[data-testid="item-card"]') as HTMLElement;
    fireEvent.click(within(card).getByRole('button', { name: /^Open/ }));
    expect(await screen.findByText("This spreadsheet can't be found in Google Drive. New answers are saved on the server.")).toBeTruthy();
  });

  it('US-078-AC3: an item with a ready spreadsheet shows no such text', async () => {
    setupHarness({ stored: FIXTURE_KEY, fetch: relay(relayState()) });
    renderApp();
    const card = (await screen.findByText('Business Law, Thursday')).closest('[data-testid="item-card"]') as HTMLElement;
    fireEvent.click(within(card).getByRole('button', { name: /^Open/ }));
    await screen.findByRole('heading', { name: 'Business Law, Thursday' });
    expect(screen.queryByText(/spreadsheet can't be found/)).toBeNull();
  });

  it('US-078-AC4: Settings › Status shows Server, Google, waiting writes and the last successful write time', async () => {
    setupHarness({ stored: FIXTURE_KEY, fetch: relay(relayState({ status: googleStatus('degraded', 4, '2026-12-01T11:48:00Z') })) });
    renderApp();
    await screen.findByText(items[0]!.name);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const section = (await screen.findByRole('heading', { name: 'Status' })).closest('section') as HTMLElement;
    await waitFor(() => expect(within(section).getByText('Connected')).toBeTruthy());
    expect(within(section).getByText('Not accepting answers')).toBeTruthy();
    expect(within(section).getByText('4')).toBeTruthy();
    expect(within(section).getByText('1 Dec 2026, 7:48 pm')).toBeTruthy();
  });

  it.each([
    ['ok', 'Working'],
    ['needs_reconnect', 'Needs reconnecting'],
    ['fake', 'Test mode, no Google'],
  ])('US-078-AC4: Google state %s reads %s', async (state, text) => {
    setupHarness({ stored: FIXTURE_KEY, fetch: relay(relayState({ status: googleStatus(state, 0) })) });
    renderApp();
    await screen.findByText(items[0]!.name);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const section = (await screen.findByRole('heading', { name: 'Status' })).closest('section') as HTMLElement;
    await waitFor(() => expect(within(section).getByText(text)).toBeTruthy());
  });

  it("US-078-AC4: Settings › Status reads Can't reach when the server does not answer", async () => {
    const state = relayState();
    state.before = (r) => (r.path === '/api/status' ? 'network' : undefined);
    setupHarness({ stored: FIXTURE_KEY, fetch: relay(state) });
    renderApp();
    await screen.findByText(items[0]!.name);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const section = (await screen.findByRole('heading', { name: 'Status' })).closest('section') as HTMLElement;
    await waitFor(() => expect(within(section).getByText("Can't reach")).toBeTruthy());
  });
});

describe('US-079 offline launch', () => {
  const seed = () =>
    localStorage.setItem(
      'home-cache',
      JSON.stringify({
        items: items.map((i) => ({ id: i.id, kind: i.kind, name: i.name, status: i.status, archived: false, sittingsCount: i.sittingsCount, submissionsCount: i.submissionsCount, questionCount: i.questionCount, lastRunAt: i.lastRunAt, createdAt: 1 })),
        archivedCount: 0,
      }),
    );

  it('US-079-AC2: launching offline shows the cached list with "Status unknown" tags and the unreachable banner', async () => {
    seed();
    setupHarness({ stored: FIXTURE_KEY, fetch: () => 'network' });
    renderApp();
    await screen.findByText("Can't reach the server. Retrying…");
    expect(screen.getAllByTestId('item-card')).toHaveLength(6);
    expect(screen.getAllByText('Status unknown')).toHaveLength(6);
    expect(screen.queryByText('Open now')).toBeNull();
    expect(screen.getByText(items[3]!.boardMeta)).toBeTruthy();
  });

  it('US-079-AC3: opening an item offline shows its cached name and the unreachable state; no bubbles are cached', async () => {
    seed();
    setupHarness({ stored: FIXTURE_KEY, fetch: () => 'network' });
    renderApp();
    const card = (await screen.findByText('Open House 2026')).closest('[data-testid="item-card"]') as HTMLElement;
    fireEvent.click(within(card).getByRole('button', { name: /^Open/ }));
    expect(await screen.findByRole('heading', { name: 'Open House 2026' })).toBeTruthy();
    await screen.findByText(CANT_REACH);
    expect((screen.getByRole('button', { name: 'More' }) as HTMLButtonElement).disabled).toBe(true);
    const cached = JSON.parse(localStorage.getItem('home-cache')!) as { items: Array<Record<string, unknown>> };
    for (const i of cached.items) expect(Object.keys(i).sort()).toEqual(['archived', 'createdAt', 'id', 'kind', 'lastRunAt', 'name', 'questionCount', 'sittingsCount', 'status', 'submissionsCount']);
  });
});
