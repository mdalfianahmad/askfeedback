import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { items, relay, relayState } from '../home/home-test-utils.ts';
import { errorBody, FIXTURE_KEY, renderApp, setupHarness, teardownHarness } from '../test/harness.tsx';

afterEach(teardownHarness);

const NOT_OPEN = 'Business Law, Thursday';
const OPEN = 'Contracts 101, Tuesday evening';

async function openItem(name = NOT_OPEN, state = relayState(), fake = false) {
  if (fake) vi.useFakeTimers({ shouldAdvanceTime: true });
  const h = setupHarness({ stored: FIXTURE_KEY, fetch: relay(state) });
  renderApp();
  const text = await screen.findByText(name);
  fireEvent.click(within(text.closest('[data-testid="item-card"]') as HTMLElement).getByRole('button', { name: /^Open/ }));
  await screen.findByTestId('screen-name');
  await screen.findByRole('heading', { name });
  return { h, state };
}
const more = () => screen.getByRole('button', { name: 'More' });
const menuItem = (n: string) => screen.getByRole('menuitem', { name: new RegExp(`^${n}`) }) as HTMLButtonElement;
const patches = (h: ReturnType<typeof setupHarness>) => h.requests().filter((r) => r.method === 'PATCH');

describe('ItemHeader', () => {
  it('US-018-AC3: "All classes and events" on an item screen returns to Home', async () => {
    await openItem();
    fireEvent.click(screen.getByRole('link', { name: 'All classes and events' }));
    await screen.findByRole('heading', { name: /Your classes and/ });
  });

  it('US-015-AC1: More › Rename turns the title into an input with Save and Cancel; Enter saves', async () => {
    const { h } = await openItem();
    fireEvent.click(more());
    fireEvent.click(menuItem('Rename'));
    const input = screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement;
    expect(input.value).toBe(NOT_OPEN);
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
    fireEvent.change(input, { target: { value: 'Business Law, Friday' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await screen.findByRole('heading', { name: 'Business Law, Friday' });
    expect(patches(h).map((r) => r.body)).toEqual([{ name: 'Business Law, Friday' }]);
    expect(screen.queryByRole('textbox', { name: 'Name' })).toBeNull();
  });

  it('US-015-AC1: Esc cancels the rename and sends nothing; Cancel does the same', async () => {
    const { h } = await openItem();
    fireEvent.click(more());
    fireEvent.click(menuItem('Rename'));
    const input = screen.getByRole('textbox', { name: 'Name' });
    fireEvent.change(input, { target: { value: 'Something else' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('textbox', { name: 'Name' })).toBeNull();
    expect(screen.getByRole('heading', { name: NOT_OPEN })).toBeTruthy();
    fireEvent.click(more());
    fireEvent.click(menuItem('Rename'));
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Other' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('heading', { name: NOT_OPEN })).toBeTruthy();
    expect(patches(h)).toHaveLength(0);
  });

  it('US-015-AC1: a rename the relay refuses (409) shows its message and keeps the input', async () => {
    const state = relayState();
    state.before = (r) => (r.method === 'PATCH' ? { status: 409, body: errorBody('NAME_TAKEN', 'A class with this name already exists.') } : undefined);
    await openItem(NOT_OPEN, state);
    fireEvent.click(more());
    fireEvent.click(menuItem('Rename'));
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Contracts 101, Tuesday evening' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('A class with this name already exists.')).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'Name' })).toBeTruthy();
  });

  it('US-015-AC4: a rename made on another laptop shows on the item screen and on Home within one 10 s poll', async () => {
    const { state } = await openItem(NOT_OPEN, relayState(), true);
    state.items = state.items.map((i) => (i.name === NOT_OPEN ? { ...i, name: 'Business Law, Friday' } : i));
    await act(() => vi.advanceTimersByTimeAsync(9_000));
    expect(screen.getByRole('heading', { name: NOT_OPEN })).toBeTruthy();
    await act(() => vi.advanceTimersByTimeAsync(1_500));
    await screen.findByRole('heading', { name: 'Business Law, Friday' });
    fireEvent.click(screen.getByRole('link', { name: 'All classes and events' }));
    await screen.findByText('Business Law, Friday');
  });

  it('US-015-AC4: Home shows another laptop\'s new name after one Home poll', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const state = relayState();
    setupHarness({ stored: FIXTURE_KEY, fetch: relay(state) });
    renderApp();
    await screen.findByText(NOT_OPEN);
    state.items = state.items.map((i) => (i.name === NOT_OPEN ? { ...i, name: 'Business Law, Friday' } : i));
    await act(() => vi.advanceTimersByTimeAsync(10_500));
    await screen.findByText('Business Law, Friday');
    expect(screen.queryByText(NOT_OPEN)).toBeNull();
  });
});

describe('More › Archive', () => {
  it('US-016-AC1: Archive asks the exact question; confirming sends PATCH {archived:true} and returns Home without the item', async () => {
    const { h } = await openItem();
    fireEvent.click(more());
    fireEvent.click(menuItem('Archive'));
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain(`Archive ${NOT_OPEN}? It disappears from Home. Its QR code shows 'Not open right now' until you unarchive it.`);
    expect(patches(h)).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Archive' }));
    await screen.findByRole('heading', { name: /Your classes and/ });
    expect(patches(h).map((r) => r.body)).toEqual([{ archived: true }]);
    await waitFor(() => expect(screen.queryByText(NOT_OPEN)).toBeNull());
  });

  it('US-016-AC1: cancelling the archive question sends nothing', async () => {
    const { h } = await openItem();
    fireEvent.click(more());
    fireEvent.click(menuItem('Archive'));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(patches(h)).toHaveLength(0);
  });

  it('US-016-AC2: Archive is disabled with "Stop the session first." while the item is open', async () => {
    const { h } = await openItem(OPEN);
    fireEvent.click(more());
    const archive = menuItem('Archive');
    expect(archive.disabled).toBe(true);
    expect(within(screen.getByRole('menu')).getByText('Stop the session first.')).toBeTruthy();
    fireEvent.click(archive);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(patches(h)).toHaveLength(0);
  });
});

describe('More › Delete', () => {
  it('US-017-AC1: Delete asks the exact question with a brick Delete button and Cancel; confirming deletes and returns Home', async () => {
    const { h } = await openItem();
    fireEvent.click(more());
    fireEvent.click(menuItem('Delete'));
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain(`Delete ${NOT_OPEN}? Its QR code stops working for good. The spreadsheet stays in Google Drive.`);
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeTruthy();
    const del = within(dialog).getByRole('button', { name: 'Delete' });
    expect(del.className).toContain('danger');
    expect(h.requests().filter((r) => r.method === 'DELETE')).toHaveLength(0);
    fireEvent.click(del);
    await screen.findByRole('heading', { name: /Your classes and/ });
    expect(h.requests().filter((r) => r.method === 'DELETE').map((r) => r.path)).toEqual([`/api/items/${items[1]!.id}`]);
    await waitFor(() => expect(screen.queryByText(NOT_OPEN)).toBeNull());
  });

  it('US-017-AC1: Cancel sends no DELETE', async () => {
    const { h } = await openItem();
    fireEvent.click(more());
    fireEvent.click(menuItem('Delete'));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(h.requests().filter((r) => r.method === 'DELETE')).toHaveLength(0);
  });

  it('US-017-AC1: a refused delete (409 SESSION_OPEN) keeps the item and shows the relay message', async () => {
    const state = relayState();
    state.before = (r) => (r.method === 'DELETE' ? { status: 409, body: errorBody('SESSION_OPEN', 'Stop the session first.') } : undefined);
    await openItem(OPEN, state);
    fireEvent.click(more());
    fireEvent.click(menuItem('Delete'));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('heading', { name: OPEN })).toBeTruthy();
  });
});

describe('Item deleted elsewhere', () => {
  it('US-018-AC4: if the item returns 404 the app returns to Home and shows the deleted-on-another-computer message', async () => {
    const { state } = await openItem(NOT_OPEN, relayState(), true);
    state.items = state.items.filter((i) => i.name !== NOT_OPEN);
    await act(() => vi.advanceTimersByTimeAsync(10_500));
    await screen.findByRole('heading', { name: /Your classes and/ });
    expect(screen.getByText('That class or event was deleted on another computer.')).toBeTruthy();
  });

  it('US-018-AC4: the message is shown once, not on the next visit to Home', async () => {
    const { state } = await openItem(NOT_OPEN, relayState(), true);
    state.items = state.items.filter((i) => i.name !== NOT_OPEN);
    await act(() => vi.advanceTimersByTimeAsync(10_500));
    await screen.findByText('That class or event was deleted on another computer.');
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    await screen.findByRole('heading', { name: 'Settings' });
    fireEvent.click(screen.getByRole('button', { name: 'Back to home' }));
    await screen.findByRole('heading', { name: /Your classes and/ });
    expect(screen.queryByText('That class or event was deleted on another computer.')).toBeNull();
  });
});
