import { emit } from '@tauri-apps/api/event';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CLASS, classRelay, liveState, type LiveState } from '../class/class-test-utils.ts';
import { googleStatus, relayState } from '../home/home-test-utils.ts';
import { openSessions } from './openSessions.ts';
import { FIXTURE_KEY, renderApp, setupHarness, teardownHarness } from '../test/harness.tsx';

afterEach(() => {
  teardownHarness();
  openSessions.reset();
});

const BASE = 'https://ask.example.org';

async function openClass(opts: { live?: LiveState; base?: string } = {}) {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const state = relayState();
  state.status = { ...googleStatus('fake'), body: { ...(googleStatus('fake').body as object), publicBaseUrl: opts.base ?? BASE } } as typeof state.status;
  const live = opts.live ?? liveState();
  const h = setupHarness({ stored: FIXTURE_KEY, fetch: classRelay(live, state), events: true, ipc: (cmd) => (cmd === 'qr_open' ? `qr-${CLASS.id}` : undefined) });
  renderApp();
  const card = (await screen.findByText(CLASS.name)).closest('[data-testid="item-card"]') as HTMLElement;
  fireEvent.click(within(card).getByText('Open class'));
  await screen.findByRole('button', { name: /Show QR code/ });
  return { h, state, live };
}
const tick = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const calls = (h: ReturnType<typeof setupHarness>, cmd: string) => h.ipc(cmd).map((e) => (e as { args: unknown }).args);

describe('QR wiring', () => {
  it('US-033-AC1: Show QR code opens the window with the item\'s kind, name and <publicBaseUrl>/c/<code> from /api/status', async () => {
    const { h } = await openClass();
    fireEvent.click(screen.getByRole('button', { name: /Show QR code/ }));
    await waitFor(() => expect(calls(h, 'qr_open')).toHaveLength(1));
    expect(calls(h, 'qr_open')[0]).toEqual({ itemId: CLASS.id, kind: 'class', name: CLASS.name, url: `${BASE}/c/MN4K7Q` });
  });

  it('US-033-AC2: pressing Show QR code again asks again (Rust focuses the open window); never a second window label', async () => {
    const { h } = await openClass();
    fireEvent.click(screen.getByRole('button', { name: /Show QR code/ }));
    await waitFor(() => expect(calls(h, 'qr_open')).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: /Show QR code/ }));
    await waitFor(() => expect(calls(h, 'qr_open')).toHaveLength(2));
    expect(new Set(calls(h, 'qr_open').map((a) => (a as { itemId: string }).itemId)).size).toBe(1);
  });

  it('US-034-AC3: when /api/status returns a different publicBaseUrl the open window is told the new address, same path', async () => {
    const { h, state } = await openClass();
    fireEvent.click(screen.getByRole('button', { name: /Show QR code/ }));
    await waitFor(() => expect(calls(h, 'qr_open')).toHaveLength(1));
    (state.status.body as { publicBaseUrl: string }).publicBaseUrl = 'https://new.example.org';
    await tick(10_100);
    await waitFor(() => expect(calls(h, 'qr_update')).toContainEqual({ itemId: CLASS.id, name: CLASS.name, url: 'https://new.example.org/c/MN4K7Q' }));
  });

  it('US-033-AC5: a rename shows in the QR window title and name within one poll', async () => {
    const { h, state } = await openClass();
    fireEvent.click(screen.getByRole('button', { name: /Show QR code/ }));
    await waitFor(() => expect(calls(h, 'qr_open')).toHaveLength(1));
    const row = state.items.find((i) => i.id === CLASS.id)!;
    row.name = 'Contracts 102';
    await tick(10_100);
    await waitFor(() => expect(calls(h, 'qr_update')).toContainEqual({ itemId: CLASS.id, name: 'Contracts 102', url: `${BASE}/c/MN4K7Q` }));
    expect(calls(h, 'qr_open')).toHaveLength(1);
  });

  it('US-033-AC5: nothing is sent to a QR window that was never opened', async () => {
    const { h, state } = await openClass();
    state.items.find((i) => i.id === CLASS.id)!.name = 'Contracts 102';
    await tick(10_100);
    expect(calls(h, 'qr_update')).toEqual([]);
  });

  it('US-033-AC4: the QR window stays open across Start and Stop', async () => {
    const live = liveState({ open: false, sitting: null });
    const { h } = await openClass({ live });
    fireEvent.click(screen.getByRole('button', { name: /Show QR code/ }));
    await waitFor(() => expect(calls(h, 'qr_open')).toHaveLength(1));
    fireEvent.click(await screen.findByRole('button', { name: 'Start session' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Stop session' }));
    await screen.findByRole('button', { name: 'Start session' });
    expect(h.ipc('qr_close')).toHaveLength(0);
    expect(h.ipc('qr_close_all')).toHaveLength(0);
  });

  it('US-033-AC4: deleting the item closes its QR window', async () => {
    const { h } = await openClass({ live: liveState({ open: false }) });
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Delete/ }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete' }).at(-1)!);
    await waitFor(() => expect(calls(h, 'qr_close')).toEqual([{ itemId: CLASS.id }]));
  });

  it('US-033-AC4: an item deleted on another computer closes its QR window too', async () => {
    const { h, state } = await openClass();
    state.items = state.items.filter((i) => i.id !== CLASS.id);
    await tick(10_100);
    await waitFor(() => expect(calls(h, 'qr_close')).toEqual([{ itemId: CLASS.id }]));
  });

  it('US-033-AC4: a 401 (disconnect) closes every QR window', async () => {
    const { h, live } = await openClass();
    live.hold.live = () => ({ status: 401, body: { error: { code: 'KEY_INVALID', message: 'That key is not valid.' } } });
    await tick(2100);
    await waitFor(() => expect(h.ipc('qr_close_all').length).toBeGreaterThan(0));
  });

  it('US-037-AC3: while a QR window is fullscreen the item screen shows "QR fullscreen on <display> · Exit" and Exit leaves fullscreen', async () => {
    const { h } = await openClass();
    expect(screen.queryByText(/QR fullscreen on/)).toBeNull();
    await act(async () => {
      await emit('qr-fullscreen-changed', { label: `qr-${CLASS.id}`, active: true, monitorName: 'Projector', strategy: 'a' });
    });
    expect((await screen.findByText(/QR fullscreen on Projector/)).textContent).toBe('QR fullscreen on Projector · ');
    fireEvent.click(screen.getByRole('button', { name: 'Exit' }));
    expect(calls(h, 'qr_exit_fullscreen')).toEqual([{ label: `qr-${CLASS.id}` }]);
    await act(async () => {
      await emit('qr-fullscreen-changed', { label: `qr-${CLASS.id}`, active: false, monitorName: null, strategy: null });
    });
    await waitFor(() => expect(screen.queryByText(/QR fullscreen on/)).toBeNull());
  });
});
