import { emit } from '@tauri-apps/api/event';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CLASS, classRelay, liveState, type LiveState } from '../class/class-test-utils.ts';
import { FIXTURE_KEY, renderApp, setupHarness, teardownHarness } from '../test/harness.tsx';
import { openSessions } from './openSessions.ts';

afterEach(() => {
  teardownHarness();
  openSessions.reset();
});

async function openClass(live: LiveState) {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const h = setupHarness({ stored: FIXTURE_KEY, fetch: classRelay(live), events: true, ipc: (cmd) => (cmd === 'qr_open' ? `qr-${CLASS.id}` : undefined) });
  renderApp();
  const card = (await screen.findByText(CLASS.name)).closest('[data-testid="item-card"]') as HTMLElement;
  fireEvent.click(within(card).getByText('Open class'));
  await screen.findByRole('button', { name: /Show QR code/ });
  return h;
}
type H = ReturnType<typeof setupHarness>;
const awake = (h: H) => h.ipc('keepawake_set').map((e) => (e as { args: { on: boolean } }).args.on);
const lastAwake = (h: H) => awake(h).at(-1);

describe('Keep the display awake (US-039-AC1)', () => {
  it('US-039-AC1: acquired when an open item\'s live screen is shown', async () => {
    const h = await openClass(liveState());
    await waitFor(() => expect(lastAwake(h)).toBe(true));
  });

  it('US-039-AC1: not acquired for a stopped item', async () => {
    const h = await openClass(liveState({ open: false, sitting: null }));
    await screen.findByRole('button', { name: 'Start session' });
    await act(async () => void (await vi.advanceTimersByTimeAsync(2100)));
    expect(awake(h).filter(Boolean)).toEqual([]);
  });

  it('US-039-AC1: released on Stop, acquired again by Start', async () => {
    const h = await openClass(liveState());
    await waitFor(() => expect(lastAwake(h)).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: 'Stop session' }));
    await waitFor(() => expect(lastAwake(h)).toBe(false));
    fireEvent.click(await screen.findByRole('button', { name: 'Start session' }));
    await waitFor(() => expect(lastAwake(h)).toBe(true));
  });

  it('US-039-AC1: released on leaving the screen when no QR window is open', async () => {
    const h = await openClass(liveState());
    await waitFor(() => expect(lastAwake(h)).toBe(true));
    fireEvent.click(screen.getByRole('link', { name: 'All classes and events' }));
    await waitFor(() => expect(lastAwake(h)).toBe(false));
  });

  it('US-039-AC1: kept on leaving the screen while a QR window of the open item is shown, released when that window closes', async () => {
    const h = await openClass(liveState());
    await waitFor(() => expect(lastAwake(h)).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: /Show QR code/ }));
    await waitFor(() => expect(h.ipc('qr_open')).toHaveLength(1));
    fireEvent.click(screen.getByRole('link', { name: 'All classes and events' }));
    await screen.findByRole('heading', { name: /Your classes and/ });
    expect(lastAwake(h)).toBe(true);
    await act(async () => {
      await emit('qr-closed', `qr-${CLASS.id}`);
    });
    await waitFor(() => expect(lastAwake(h)).toBe(false));
  });

  it('US-039-AC1: released when Stop is pressed even with the QR window open', async () => {
    const h = await openClass(liveState());
    fireEvent.click(screen.getByRole('button', { name: /Show QR code/ }));
    await waitFor(() => expect(h.ipc('qr_open')).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: 'Stop session' }));
    await waitFor(() => expect(lastAwake(h)).toBe(false));
  });

  it('US-039-AC1: a failing keep-awake command never breaks the screen', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setupHarness({ stored: FIXTURE_KEY, fetch: classRelay(liveState()), events: true, ipc: (cmd) => { if (cmd === 'keepawake_set') throw new Error('no assertion'); return undefined; } });
    renderApp();
    const card = (await screen.findByText(CLASS.name)).closest('[data-testid="item-card"]') as HTMLElement;
    fireEvent.click(within(card).getByText('Open class'));
    expect(await screen.findByRole('button', { name: 'Stop session' })).toBeTruthy();
  });
});

describe('Quit with an open session (US-087-AC2)', () => {
  const MSG = 'A session is still open. Phones can keep sending until someone stops it. Quit anyway?';

  it('US-087-AC2: the host screen tells Rust whether it shows an open session', async () => {
    const h = await openClass(liveState());
    await waitFor(() => expect(h.ipc('open_session_set').map((e) => (e as { args: { open: boolean } }).args.open).at(-1)).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: 'Stop session' }));
    await waitFor(() => expect(h.ipc('open_session_set').map((e) => (e as { args: { open: boolean } }).args.open).at(-1)).toBe(false));
  });

  it('US-087-AC2: quitting while this laptop shows an open session asks, with Quit and Cancel; Cancel quits nothing', async () => {
    const h = await openClass(liveState());
    await waitFor(() => expect(lastAwake(h)).toBe(true));
    await act(async () => {
      await emit('quit-requested', null);
    });
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain(MSG);
    expect(within(dialog).getByRole('button', { name: 'Quit' })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(h.ipc('app_quit')).toHaveLength(0);
  });

  it('US-087-AC2: Quit exits and leaves the session open on the relay (no Stop is sent)', async () => {
    const live = liveState();
    const h = await openClass(live);
    await waitFor(() => expect(lastAwake(h)).toBe(true));
    await act(async () => {
      await emit('quit-requested', null);
    });
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Quit' }));
    await waitFor(() => expect(h.ipc('app_quit')).toHaveLength(1));
    expect(live.calls.filter((c) => c.includes('/session/stop'))).toEqual([]);
    expect(live.open).toBe(true);
  });

  it('US-087-AC2: with no open session shown, a quit request goes straight through without a question', async () => {
    const h = await openClass(liveState({ open: false, sitting: null }));
    await screen.findByRole('button', { name: 'Start session' });
    await act(async () => {
      await emit('quit-requested', null);
    });
    await waitFor(() => expect(h.ipc('app_quit')).toHaveLength(1));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
