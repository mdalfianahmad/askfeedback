import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { homeCache } from '../session/homeCache.ts';
import { FIXTURE_DISPLAY, FIXTURE_KEY, STATUS_OK, errorBody, renderApp, setupHarness, teardownHarness, type FetchHandler, type HarnessOptions } from '../test/harness.tsx';

afterEach(teardownHarness);

const MASKED = '••••-••••-••••-8HNB';
const NOT_CHANGED = 'The key was not changed. Try again.';

async function openSettings(fetch: FetchHandler = () => STATUS_OK, extra: HarnessOptions = {}) {
  const h = setupHarness({ stored: FIXTURE_KEY, fetch, ...extra });
  renderApp();
  await screen.findByRole('heading', { name: /Your classes and/ });
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
  await screen.findByRole('heading', { name: 'Settings' });
  return h;
}
const keyText = () => screen.getByTestId('workspace-key').textContent;
const rotateButton = () => screen.getByRole('button', { name: 'Rotate key' }) as HTMLButtonElement;

async function confirmRotate() {
  await waitFor(() => expect(rotateButton().disabled).toBe(false));
  fireEvent.click(rotateButton());
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Rotate key' }));
}

describe('Home → Settings', () => {
  it('US-007-AC1: Home has a gear button labelled Settings that opens Settings', async () => {
    await openSettings();
    expect(screen.getByRole('heading', { name: 'Workspace' })).toBeTruthy();
  });

  it('US-086-AC3: Settings and Home show no "Preview:" text', async () => {
    await openSettings();
    expect(document.body.textContent).not.toMatch(/Preview:/);
    fireEvent.click(screen.getByRole('button', { name: 'Back to home' }));
    await screen.findByRole('heading', { name: /Your classes and/ });
    expect(document.body.textContent).not.toMatch(/Preview:/);
  });

  it('Settings › Status and Settings › App are labelled sections for later sessions', async () => {
    await openSettings();
    expect(screen.getByRole('heading', { name: 'Status' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'App' })).toBeTruthy();
  });
});

describe('Settings › Workspace key', () => {
  it('US-007-AC2: the key is masked as ••••-••••-••••-8HNB', async () => {
    await openSettings();
    expect(keyText()).toBe(MASKED);
    expect(document.body.textContent).not.toContain(FIXTURE_DISPLAY);
  });

  it('US-007-AC3: Show reveals, Hide masks, leaving Settings masks', async () => {
    await openSettings();
    fireEvent.click(screen.getByRole('button', { name: 'Show' }));
    expect(keyText()).toBe(FIXTURE_DISPLAY);
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
    expect(keyText()).toBe(MASKED);
    fireEvent.click(screen.getByRole('button', { name: 'Show' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back to home' }));
    await screen.findByRole('heading', { name: /Your classes and/ });
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    await screen.findByRole('heading', { name: 'Settings' });
    expect(keyText()).toBe(MASKED);
  });

  it('US-007-AC4: Copy key copies the formatted key and reads Copied for 2 seconds', async () => {
    const h = await openSettings();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fireEvent.click(screen.getByRole('button', { name: 'Copy key' }));
    await screen.findByRole('button', { name: 'Copied' });
    expect(h.ipc('plugin:clipboard-manager|write_text').map((e) => e.kind === 'ipc' && e.args)).toEqual([{ text: FIXTURE_DISPLAY }]);
    act(() => vi.advanceTimersByTime(1_900));
    expect(screen.queryByRole('button', { name: 'Copied' })).not.toBeNull();
    act(() => vi.advanceTimersByTime(100));
    expect(screen.queryByRole('button', { name: 'Copy key' })).not.toBeNull();
  });
});

describe('Settings › Rotate key', () => {
  it('US-008-AC3: Rotate key asks with Cancel and Rotate key; Cancel sends nothing', async () => {
    const h = await openSettings();
    await waitFor(() => expect(rotateButton().disabled).toBe(false));
    fireEvent.click(rotateButton());
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Rotate the workspace key? Every other computer will be disconnected and will need the new key.');
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(h.requests().filter((r) => r.path === '/api/workspace/rotate')).toEqual([]);
    expect(h.ipc('key_pending_set')).toEqual([]);
  });

  it('US-008-AC4: the pending entry is saved before the request; on 200 it replaces the key and pending is deleted', async () => {
    const h = await openSettings((r) => (r.path === '/api/workspace/rotate' ? { status: 200, body: { ok: true } } : STATUS_OK));
    await confirmRotate();
    await screen.findByText('I have saved my key');
    const order = h.log
      .filter((e) => (e.kind === 'ipc' && e.cmd.startsWith('key_')) || (e.kind === 'fetch' && e.path === '/api/workspace/rotate'))
      .map((e) => (e.kind === 'ipc' ? e.cmd : `fetch ${e.path}`));
    // key_get and key_pending_get are the launch reads (US-087-AC3 and the leftover-rotation check).
    expect(order).toEqual(['key_get', 'key_pending_get', 'key_pending_set', 'fetch /api/workspace/rotate', 'key_set', 'key_pending_delete']);
    const rotate = h.requests().find((r) => r.path === '/api/workspace/rotate')!;
    const newKey = (rotate.body as { newKey: string }).newKey;
    expect(rotate.auth).toBe(`Bearer ${FIXTURE_KEY}`);
    expect(newKey).not.toBe(FIXTURE_KEY);
    expect(h.ipc('key_pending_set').map((e) => e.kind === 'ipc' && e.args)).toEqual([{ key: newKey }]);
    expect(h.store.get('workspace-key')).toBe(newKey);
    expect(h.store.has('workspace-key-pending')).toBe(false);
  });

  it('US-008-AC5: no response → verify with the pending key; 200 means the rotation happened (commit)', async () => {
    const h = await openSettings((r) => {
      if (r.path === '/api/workspace/rotate') return 'network';
      if (r.path === '/api/workspace/verify') return { status: 200, body: { ok: true } };
      return STATUS_OK;
    });
    await confirmRotate();
    await screen.findByText('I have saved my key');
    const newKey = h.store.get('workspace-key')!;
    expect(newKey).not.toBe(FIXTURE_KEY);
    const verify = h.requests().find((r) => r.path === '/api/workspace/verify')!;
    expect(verify.auth).toBe(`Bearer ${newKey}`);
    expect(h.store.has('workspace-key-pending')).toBe(false);
    // the committed key is the one shown once
    expect(screen.getByTestId('rotated-key').textContent).toBe(newKey.match(/.{4}/g)!.join('-'));
    expect(h.ipc('key_set').map((e) => e.kind === 'ipc' && e.args)).toEqual([{ key: newKey }]);
  });

  it('US-008-AC5: no response → verify 401 means it did not happen: delete pending, keep the old key, say so', async () => {
    const h = await openSettings((r) => {
      if (r.path === '/api/workspace/rotate') return 'network';
      if (r.path === '/api/workspace/verify') return { status: 401, body: errorBody('KEY_INVALID') };
      return STATUS_OK;
    });
    await confirmRotate();
    expect((await screen.findByRole('alert')).textContent).toContain(NOT_CHANGED);
    expect(h.store.get('workspace-key')).toBe(FIXTURE_KEY);
    expect(h.store.has('workspace-key-pending')).toBe(false);
    expect(h.ipc('key_set')).toEqual([]);
    // the verify 401 belongs to the rotation, not the global handler: still in Settings, key kept
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy();
    expect(h.ipc('key_delete')).toEqual([]);
  });

  it('US-008-AC5: no response and verify unreachable too: the pending entry is kept for the next launch, the old key stays', async () => {
    const h = await openSettings((r) => (r.path.startsWith('/api/workspace') ? 'network' : STATUS_OK));
    await confirmRotate();
    expect((await screen.findByRole('alert')).textContent).toContain("Can't reach the server");
    expect(h.store.get('workspace-key')).toBe(FIXTURE_KEY);
    expect(h.store.has('workspace-key-pending')).toBe(true);
  });

  it('US-008-AC5: at launch a leftover pending key is verified: 200 commits it', async () => {
    const pending = '2D8HNBK7QM4TX9WR';
    const h = setupHarness({ stored: FIXTURE_KEY, pending, fetch: (r) => (r.path === '/api/workspace/verify' ? { status: 200, body: {} } : STATUS_OK) });
    renderApp();
    await screen.findByRole('heading', { name: /Your classes and/ });
    expect(h.store.get('workspace-key')).toBe(pending);
    expect(h.store.has('workspace-key-pending')).toBe(false);
  });

  it('US-008-AC5: at launch a leftover pending key that gets 401 is deleted and the old key kept', async () => {
    const h = setupHarness({ stored: FIXTURE_KEY, pending: '2D8HNBK7QM4TX9WR', fetch: (r) => (r.path === '/api/workspace/verify' ? { status: 401, body: errorBody('KEY_INVALID') } : { status: 200, body: { items: [], archivedCount: 0 } }) });
    renderApp();
    await screen.findByRole('heading', { name: /Your classes and/ });
    expect(h.store.get('workspace-key')).toBe(FIXTURE_KEY);
    expect(h.store.has('workspace-key-pending')).toBe(false);
  });

  it('US-008-AC5: a non-401 rejection (422) deletes pending and keeps the old key', async () => {
    const h = await openSettings((r) => (r.path === '/api/workspace/rotate' ? { status: 422, body: errorBody('VALIDATION') } : STATUS_OK));
    await confirmRotate();
    expect((await screen.findByRole('alert')).textContent).toContain(NOT_CHANGED);
    expect(h.store.get('workspace-key')).toBe(FIXTURE_KEY);
    expect(h.store.has('workspace-key-pending')).toBe(false);
  });

  it('US-008-AC6: after success the new key is shown once with Copy; Done stays disabled until ticked', async () => {
    const h = await openSettings((r) => (r.path === '/api/workspace/rotate' ? { status: 200, body: {} } : STATUS_OK));
    await confirmRotate();
    await screen.findByText('I have saved my key');
    const newKey = h.store.get('workspace-key')!;
    const shown = newKey.match(/.{4}/g)!.join('-');
    expect(screen.getByTestId('rotated-key').textContent).toBe(shown);
    const panel = screen.getByTestId('rotated-panel');
    expect(within(panel).getByRole('button', { name: 'Copy key' })).toBeTruthy();
    const done = within(panel).getByRole('button', { name: 'Done' }) as HTMLButtonElement;
    expect(done.disabled).toBe(true);
    fireEvent.click(within(panel).getByRole('checkbox', { name: 'I have saved my key' }));
    expect(done.disabled).toBe(false);
    fireEvent.click(within(panel).getByRole('checkbox', { name: 'I have saved my key' }));
    expect(done.disabled).toBe(true);
    fireEvent.click(within(panel).getByRole('checkbox', { name: 'I have saved my key' }));
    fireEvent.click(done);
    expect(screen.queryByTestId('rotated-panel')).toBeNull();
    expect(keyText()).toBe(`••••-••••-••••-${shown.slice(-4)}`);
  });

  it('US-008-AC7: Rotate key is disabled while the relay is unreachable', async () => {
    let up = false;
    const h = await openSettings((r) => (r.path === '/api/status' ? (up ? STATUS_OK : 'network') : { status: 200, body: {} }));
    await waitFor(() => expect(h.requests().some((r) => r.path === '/api/status')).toBe(true));
    expect(rotateButton().disabled).toBe(true);
    fireEvent.click(rotateButton());
    expect(screen.queryByRole('dialog')).toBeNull();
    up = true;
    await waitFor(() => expect(rotateButton().disabled).toBe(false), { timeout: 4000 });
  });
});

describe('Settings › Disconnect', () => {
  it('US-010-AC1: confirming deletes the stored key and the Home cache and shows Connect', async () => {
    const h = await openSettings();
    homeCache.set({ items: [] });
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect this computer' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain(
      "Disconnect this computer? You'll need the workspace key to connect again. Classes, events and spreadsheets are not affected.",
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Disconnect' }));
    await screen.findByRole('heading', { name: 'Connect this computer' });
    expect(h.store.has('workspace-key')).toBe(false);
    expect(homeCache.get()).toBeNull();
  });

  it('US-010-AC1: Cancel keeps everything', async () => {
    const h = await openSettings();
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect this computer' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(h.store.get('workspace-key')).toBe(FIXTURE_KEY);
    expect(h.ipc('key_delete')).toEqual([]);
  });

  it('US-010-AC2: Disconnect makes no relay call and works offline', async () => {
    const h = await openSettings(() => 'network');
    const before = h.requests().length;
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect this computer' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Disconnect' }));
    await screen.findByRole('heading', { name: 'Connect this computer' });
    expect(h.requests().length).toBe(before);
    expect(h.store.has('workspace-key')).toBe(false);
  });
});
