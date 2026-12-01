// Review fixes B1/B1b: a 401 that belongs to an old key, or to a rotation whose result is unknown,
// must not delete the key or show Connect.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FIXTURE_KEY, STATUS_OK, errorBody, renderApp, setupHarness, teardownHarness, type FetchReply } from '../test/harness.tsx';

afterEach(teardownHarness);

const PENDING = '2D8HNBK7QM4TX9WR';
const ROTATED_AWAY = "This computer's key no longer works.";

async function toSettings() {
  renderApp();
  await screen.findByRole('heading', { name: /Your classes and/ });
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
  await screen.findByRole('heading', { name: 'Settings' });
}
const rotateButton = () => screen.getByRole('button', { name: /^(Rotate key|Rotating…)$/ }) as HTMLButtonElement;
async function confirmRotate() {
  await waitFor(() => expect(rotateButton().disabled).toBe(false));
  fireEvent.click(rotateButton());
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Rotate key' }));
}

describe('rotation vs the global 401 handler', () => {
  it('US-008-AC4: a status poll sent with the old key that gets 401 after the rotation commits does not disconnect', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let statusN = 0;
    let release: (r: FetchReply) => void = () => {};
    const h = setupHarness({
      stored: FIXTURE_KEY,
      fetch: (r) => {
        if (r.path === '/api/status') {
          statusN += 1;
          // Only the second poll (sent with the old key) is held back. The poller restarts after the
          // rotation and sends a third poll; it must not take over `release`, or the 401 below would
          // answer a request that carries the NEW key (a legitimate disconnect).
          return statusN === 2 ? new Promise<FetchReply>((res) => (release = res)) : STATUS_OK;
        }
        if (r.path === '/api/workspace/rotate') return { status: 200, body: { ok: true } };
        return STATUS_OK;
      },
    });
    await toSettings();
    await waitFor(() => expect(rotateButton().disabled).toBe(false));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(statusN).toBe(2);
    const oldKeyPoll = h.requests().filter((r) => r.path === '/api/status')[1]!;
    expect(oldKeyPoll.auth).toBe(`Bearer ${FIXTURE_KEY}`);
    await confirmRotate();
    await screen.findByTestId('rotated-key');
    const newKey = h.store.get('workspace-key')!;
    expect(newKey).not.toBe(FIXTURE_KEY);
    await act(async () => {
      release({ status: 401, body: errorBody('KEY_INVALID') });
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(h.ipc('key_delete')).toEqual([]);
    expect(screen.queryByRole('heading', { name: 'Connect this computer' })).toBeNull();
    expect(screen.getByTestId('rotated-key').textContent).toBe(newKey.match(/.{4}/g)!.join('-'));
    expect(h.store.get('workspace-key')).toBe(newKey);
  });

  it('US-008-AC4: the Settings poller is paused while a rotation is in flight', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let release: (r: FetchReply) => void = () => {};
    const h = setupHarness({
      stored: FIXTURE_KEY,
      fetch: (r) => (r.path === '/api/workspace/rotate' ? new Promise<FetchReply>((res) => (release = res)) : STATUS_OK),
    });
    await toSettings();
    await confirmRotate();
    await waitFor(() => expect(h.requests().some((r) => r.path === '/api/workspace/rotate')).toBe(true));
    const before = h.requests().filter((r) => r.path === '/api/status').length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(35_000);
    });
    expect(h.requests().filter((r) => r.path === '/api/status').length).toBe(before);
    await act(async () => {
      release({ status: 200, body: { ok: true } });
      await vi.advanceTimersByTimeAsync(10_500);
    });
    // polling resumes after the rotation, with the new key
    const after = h.requests().filter((r) => r.path === '/api/status');
    expect(after.length).toBeGreaterThan(before);
    expect(after.at(-1)!.auth).toBe(`Bearer ${h.store.get('workspace-key')}`);
  });

  it('US-008-AC5: a 401 on the old key with a pending key present verifies the pending key first; 200 commits it, no Connect', async () => {
    let verifyN = 0;
    const h = setupHarness({
      stored: FIXTURE_KEY,
      pending: PENDING,
      fetch: (r) => {
        if (r.path === '/api/workspace/verify') return ++verifyN === 1 ? 'network' : { status: 200, body: { ok: true } };
        if (r.path === '/api/status') return r.auth === `Bearer ${FIXTURE_KEY}` ? { status: 401, body: errorBody('KEY_INVALID') } : STATUS_OK;
        return STATUS_OK;
      },
    });
    await toSettings();
    await waitFor(() => expect(h.store.get('workspace-key')).toBe(PENDING));
    expect(h.store.has('workspace-key-pending')).toBe(false);
    expect(h.ipc('key_delete')).toEqual([]);
    expect(screen.queryByRole('heading', { name: 'Connect this computer' })).toBeNull();
    const verifies = h.requests().filter((r) => r.path === '/api/workspace/verify');
    expect(verifies.at(-1)!.auth).toBe(`Bearer ${PENDING}`);
    await waitFor(() => expect(screen.getByTestId('workspace-key').textContent).toBe('••••-••••-••••-X9WR'));
  });

  it('US-008-AC5: a 401 on the old key whose pending key also gets 401: pending and key deleted, Connect shown', async () => {
    let verifyN = 0;
    const h = setupHarness({
      stored: FIXTURE_KEY,
      pending: PENDING,
      fetch: (r) => {
        if (r.path === '/api/workspace/verify') return ++verifyN === 1 ? 'network' : { status: 401, body: errorBody('KEY_INVALID') };
        if (r.path === '/api/status') return { status: 401, body: errorBody('KEY_INVALID') };
        return STATUS_OK;
      },
    });
    await toSettings();
    await screen.findByRole('heading', { name: 'Connect this computer' });
    expect(screen.getByRole('alert').textContent).toContain(ROTATED_AWAY);
    await waitFor(() => expect(h.store.size).toBe(0));
  });

  it('US-009-AC1: the global handler acts only on KEY_INVALID', async () => {
    const h = setupHarness({ stored: FIXTURE_KEY, fetch: () => ({ status: 401, body: errorBody('SOMETHING_ELSE') }) });
    await toSettings();
    await waitFor(() => expect(h.requests().some((r) => r.path === '/api/status')).toBe(true));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(h.ipc('key_delete')).toEqual([]);
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy();
  });
});
