import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { activePollerCount, createPoller } from './api/poller.ts';
import { homeCache } from './session/homeCache.ts';
import { FIXTURE_KEY, STATUS_OK, errorBody, renderApp, setupHarness, teardownHarness } from './test/harness.tsx';

afterEach(teardownHarness);

const ROTATED = "This computer's key no longer works. It may have been changed on another computer. Enter the current key.";

describe('launch', () => {
  it('US-087-AC3: relaunch opens Home when a key is stored', async () => {
    const h = setupHarness({ stored: FIXTURE_KEY });
    renderApp();
    await screen.findByRole('heading', { name: /Your classes and/ });
    expect(h.ipc('key_get')).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: 'Connect this computer' })).toBeNull();
  });

  it('US-087-AC3: relaunch opens Connect when no key is stored', async () => {
    setupHarness({ stored: null });
    renderApp();
    await screen.findByRole('heading', { name: 'Connect this computer' });
    expect(screen.queryByRole('heading', { name: /Your classes and/ })).toBeNull();
  });

  it('US-004-AC4: if key_get fails the app shows Connect with the message and the technical line', async () => {
    setupHarness({ keyGetError: 'User interaction is not allowed.' });
    renderApp();
    await screen.findByRole('heading', { name: 'Connect this computer' });
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain("This computer couldn't read the saved key. Enter it again.");
    expect(alert.textContent).toContain('Credential store error: User interaction is not allowed.');
  });

  it('US-004-AC4: a store error that echoes the key never shows it', async () => {
    setupHarness({ keyGetError: `no entry for ${FIXTURE_KEY}` });
    renderApp();
    await screen.findByRole('heading', { name: 'Connect this computer' });
    expect(document.body.textContent).not.toContain(FIXTURE_KEY);
    expect(screen.getByRole('alert').textContent).toContain('Credential store error: no entry for [key]');
  });

  it('US-087-AC3: launch makes no relay call when no rotation is pending', async () => {
    const h = setupHarness({ stored: FIXTURE_KEY });
    renderApp();
    await screen.findByRole('heading', { name: /Your classes and/ });
    // Home's own list poll (S7) is not a launch call; nothing else may be sent (no verify, no status).
    expect(h.requests().filter((r) => !r.path.startsWith('/api/items'))).toEqual([]);
  });
});

describe('US-009 global 401', () => {
  async function inSettingsWith401() {
    let homeStatusCalls = 0;
    const h = setupHarness({
      stored: FIXTURE_KEY,
      // Home's list answers; every other call (the Settings status poll, an action) gets the 401.
      // Home's list and its one status call answer; the Settings status poll gets the 401.
      fetch: (r) => {
        if (r.path.startsWith('/api/items')) return { status: 200, body: { items: [], archivedCount: 0 } };
        if (r.path === '/api/status' && homeStatusCalls++ === 0) return STATUS_OK;
        return { status: 401, body: errorBody('KEY_INVALID') };
      },
    });
    homeCache.set({ items: ['cached'] });
    renderApp();
    await screen.findByRole('heading', { name: /Your classes and/ });
    // a second poller (stands in for Home/live pollers of later screens)
    createPoller(() => new Promise(() => {}), 2_000).start();
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    return h;
  }

  it('US-009-AC1: a 401 KEY_INVALID deletes the key, stops all pollers, closes QR windows and shows Connect with the message', async () => {
    const h = await inSettingsWith401();
    await screen.findByRole('heading', { name: 'Connect this computer' });
    expect(screen.getByRole('alert').textContent).toContain(ROTATED);
    await waitFor(() => expect(h.ipc('qr_close_all')).toHaveLength(1));
    expect(h.ipc('key_delete')).toHaveLength(1);
    expect(h.store.has('workspace-key')).toBe(false);
    expect(activePollerCount()).toBe(0);
    expect(homeCache.get()).toBeNull();
  });

  it('US-009-AC2: a 401 during an action leads to the same screen with no retry loop', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let statusCalls = 0;
    const h = setupHarness({
      stored: FIXTURE_KEY,
      fetch: (r) => {
        if (r.path === '/api/status') return statusCalls++ < 2 ? STATUS_OK : { status: 401, body: errorBody('KEY_INVALID') };
        if (r.path.startsWith('/api/items')) return { status: 200, body: { items: [], archivedCount: 0 } };
        return { status: 401, body: errorBody('KEY_INVALID') };
      },
    });
    renderApp();
    await screen.findByRole('heading', { name: /Your classes and/ });
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const rotate = (await screen.findByRole('button', { name: 'Rotate key' })) as HTMLButtonElement;
    await waitFor(() => expect(rotate.disabled).toBe(false));
    fireEvent.click(rotate);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Rotate key' }));
    await screen.findByRole('heading', { name: 'Connect this computer' });
    expect(screen.getByRole('alert').textContent).toContain(ROTATED);
    // well past the SC-10 backoff window (2+4+8+15+15 s): nothing is retried
    const before = h.requests().length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(h.requests().length).toBe(before);
    expect(h.requests().filter((r) => r.path === '/api/workspace/rotate')).toHaveLength(1);
    expect(h.ipc('key_delete')).toHaveLength(1);
    // the rotation's pending key does not survive a 401
    expect(h.store.has('workspace-key-pending')).toBe(false);
    expect(activePollerCount()).toBe(0);
  });
});

import { within } from '@testing-library/react';
