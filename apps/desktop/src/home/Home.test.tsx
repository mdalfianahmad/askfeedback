import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FIXTURE_KEY, renderApp, setupHarness, teardownHarness } from '../test/harness.tsx';
import { items, relay, relayState, toApi } from './home-test-utils.ts';

afterEach(teardownHarness);

async function openHome(state = relayState(), fake = false) {
  if (fake) vi.useFakeTimers({ shouldAdvanceTime: true });
  const h = setupHarness({ stored: FIXTURE_KEY, fetch: relay(state) });
  renderApp();
  await screen.findByRole('heading', { name: /Your classes and/ });
  await screen.findByText(items[0]!.name);
  return h;
}
const card = (name: string) => screen.getByText(name).closest('[data-testid="item-card"]') as HTMLElement;
const itemRequests = (h: ReturnType<typeof setupHarness>) => h.requests().filter((r) => r.path.startsWith('/api/items') && r.method === 'GET');

describe('Home cards', () => {
  it('US-012-AC3: each card shows kind tag, status, name, meta and the action, in the board colours', async () => {
    await openHome();
    const c = within(card('Contracts 101, Tuesday evening'));
    const tag = c.getByText('CLASS');
    expect(tag.style.background).toBe('rgb(20, 107, 58)');
    expect(c.getByText('Open now').style.color).toBe('rgb(20, 107, 58)');
    expect(c.getByText('Open class')).toBeTruthy();
    const e = within(card('Open House 2026'));
    expect(e.getByText('EVENT').style.background).toBe('rgb(121, 38, 25)');
    expect(e.getByText('Not open').style.color).toBe('rgb(100, 92, 83)');
    expect(e.getByText('Open event')).toBeTruthy();
  });

  it('US-012-AC4: the six board fixtures show the board meta lines exactly', async () => {
    await openHome();
    for (const i of items) expect(within(card(i.name)).getByText(i.boardMeta).textContent).toBe(i.boardMeta);
    expect(within(card(items[0]!.name)).getByText('6 sittings held. 84 questions logged. Last run 25 Nov 2026.')).toBeTruthy();
  });

  it('US-012-AC5: filter pills All, Classes, Events filter the list; the selected pill is maroon', async () => {
    await openHome();
    const pill = (n: string) => screen.getByRole('tab', { name: n });
    expect(pill('All').getAttribute('aria-selected')).toBe('true');
    expect(pill('All').style.background).toBe('rgb(107, 10, 12)');
    expect(pill('Events').style.background).not.toBe('rgb(107, 10, 12)');
    fireEvent.click(pill('Classes'));
    expect(screen.getAllByTestId('item-card')).toHaveLength(3);
    expect(screen.queryByText('Open House 2026')).toBeNull();
    expect(pill('Classes').style.background).toBe('rgb(107, 10, 12)');
    expect(pill('All').style.background).not.toBe('rgb(107, 10, 12)');
    fireEvent.click(pill('Events'));
    expect(screen.getAllByTestId('item-card')).toHaveLength(3);
    expect(screen.queryByText('Business Law, Thursday')).toBeNull();
    fireEvent.click(pill('All'));
    expect(screen.getAllByTestId('item-card')).toHaveLength(6);
  });

  it('US-012-AC6: empty workspace and empty filters show their texts', async () => {
    setupHarness({ stored: FIXTURE_KEY, fetch: relay(relayState({ items: [] })) });
    renderApp();
    await screen.findByText('No classes or events yet. Press New to make your first one.');
    fireEvent.click(screen.getByRole('tab', { name: 'Classes' }));
    expect(screen.getByText('No classes yet.')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Events' }));
    expect(screen.getByText('No events yet.')).toBeTruthy();
  });

  it('US-012-AC6: a filter with no matches in a non-empty list shows the filter text, not the workspace text', async () => {
    const onlyEvents = items.filter((i) => i.kind === 'event').map((i) => toApi(i));
    setupHarness({ stored: FIXTURE_KEY, fetch: relay(relayState({ items: onlyEvents })) });
    renderApp();
    await screen.findByText('Open House 2026');
    fireEvent.click(screen.getByRole('tab', { name: 'Classes' }));
    expect(screen.getByText('No classes yet.')).toBeTruthy();
    expect(screen.queryByText(/Press New/)).toBeNull();
  });

  it('US-012-AC7: a long name is clamped to two lines and the full name is the card title', async () => {
    const long = 'A very long class name '.repeat(8).trim();
    setupHarness({ stored: FIXTURE_KEY, fetch: relay(relayState({ items: [toApi({ ...items[0]!, name: long })] })) });
    renderApp();
    const name = await screen.findByText(long);
    expect(name.closest('[data-testid="item-card"]')!.getAttribute('title')).toBe(long);
    expect(name.className).toContain('clamp-2');
  });
});

describe('Home → item screens', () => {
  it('US-018-AC1: a class card opens the class screen', async () => {
    await openHome();
    fireEvent.click(within(card('Business Law, Thursday')).getByText('Open class'));
    expect((await screen.findByTestId('screen-name')).textContent).toBe('Class');
  });

  it('US-018-AC2: an event card opens Event live when open and the builder when not open', async () => {
    await openHome();
    fireEvent.click(within(card('Annual Community Dinner')).getByText('Open event'));
    expect((await screen.findByTestId('screen-name')).textContent).toBe('Event');
    fireEvent.click(screen.getByRole('link', { name: 'All classes and events' }));
    await screen.findByText('Open House 2026');
    fireEvent.click(within(card('Open House 2026')).getByText('Open event'));
    expect((await screen.findByTestId('screen-name')).textContent).toBe('Event builder');
  });
});

describe('Archived items', () => {
  const archivedItem = toApi({ ...items[2]!, id: 'it_archived00000000001', name: 'Old Seminar', archived: true }, { archived: true });

  it('US-016-AC3: archived items are hidden; "Show archived (n)" appears under the list when n > 0; archived cards carry ARCHIVED and Unarchive', async () => {
    const state = relayState({ archived: [archivedItem] });
    const h = await openHome(state);
    expect(screen.queryByText('Old Seminar')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show archived (1)' }));
    const c = within(await screen.findByText('Old Seminar').then((e) => e.closest('[data-testid="item-card"]') as HTMLElement));
    expect(c.getByText('ARCHIVED')).toBeTruthy();
    fireEvent.click(c.getByRole('button', { name: 'Unarchive' }));
    await waitFor(() => expect(h.requests().some((r) => r.method === 'PATCH' && r.path === `/api/items/${archivedItem.id}`)).toBe(true));
    expect(h.requests().find((r) => r.method === 'PATCH')!.body).toEqual({ archived: false });
  });

  it('US-016-AC3: with no archived items there is no Show archived control', async () => {
    await openHome();
    expect(screen.queryByRole('button', { name: /Show archived/ })).toBeNull();
  });
});

describe('Home poller', () => {
  it('US-019-AC1: Home polls GET /api/items every 10 s; a status change in the second response shows after 10 s', async () => {
    const state = relayState();
    const h = await openHome(state, true);
    expect(within(card('Business Law, Thursday')).getByText('Not open')).toBeTruthy();
    state.items = state.items.map((i) => (i.name === 'Business Law, Thursday' ? { ...i, status: 'open' as const } : i));
    await act(() => vi.advanceTimersByTimeAsync(9_000));
    expect(within(card('Business Law, Thursday')).getByText('Not open')).toBeTruthy();
    expect(itemRequests(h).filter((r) => !r.path.includes('archived')).length).toBe(1);
    await act(() => vi.advanceTimersByTimeAsync(1_500));
    await waitFor(() => expect(within(card('Business Law, Thursday')).getByText('Open now')).toBeTruthy());
    expect(itemRequests(h).length).toBe(2);
  });

  it('US-019-AC2: a failed poll keeps the current list on screen', async () => {
    const state = relayState();
    await openHome(state, true);
    state.before = () => 'network';
    await act(() => vi.advanceTimersByTimeAsync(10_500));
    expect(screen.getAllByTestId('item-card')).toHaveLength(6);
    expect(screen.getByText('Open House 2026')).toBeTruthy();
  });

  it('US-019-AC3: after leaving Home no further /api/items requests are made over 30 s', async () => {
    const h = await openHome(relayState(), true);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    await screen.findByRole('heading', { name: 'Settings' });
    const before = itemRequests(h).length;
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(itemRequests(h).length).toBe(before);
  });
});

describe('Home cache', () => {
  it('US-079-AC1: each successful Home load saves the list to localStorage, without key or URLs', async () => {
    expect(localStorage.length).toBe(0);
    await openHome();
    await waitFor(() => expect(localStorage.length).toBeGreaterThan(0));
    const dump = Array.from({ length: localStorage.length }, (_, i) => `${localStorage.key(i)}=${localStorage.getItem(localStorage.key(i)!)}`).join('\n');
    expect(dump).toContain('Contracts 101, Tuesday evening');
    expect(dump).toContain('Open House 2026');
    expect(dump).not.toContain(FIXTURE_KEY);
    expect(dump).not.toMatch(/https?:|docs\.google|secret-sheet-id/);
  });

  it('US-079-AC4: the cache is cleared on Disconnect', async () => {
    await openHome();
    await waitFor(() => expect(localStorage.length).toBeGreaterThan(0));
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    await screen.findByRole('heading', { name: 'Settings' });
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect this computer' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Disconnect' }));
    await screen.findByRole('heading', { name: 'Connect this computer' });
    expect(localStorage.length).toBe(0);
  });

  it('US-079-AC4: the cache is cleared on a 401', async () => {
    const state = relayState();
    await openHome(state, true);
    await waitFor(() => expect(localStorage.length).toBeGreaterThan(0));
    state.before = () => ({ status: 401, body: { error: { code: 'KEY_INVALID', message: 'no' } } });
    await act(() => vi.advanceTimersByTimeAsync(10_500));
    await screen.findByRole('heading', { name: 'Connect this computer' });
    expect(localStorage.length).toBe(0);
  });
});
