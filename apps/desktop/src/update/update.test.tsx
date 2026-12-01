import { emit } from '@tauri-apps/api/event';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openSessions } from '../session/openSessions.ts';
import { FIXTURE_KEY, STATUS_OK, renderApp, setupHarness, teardownHarness, type FetchHandler, type Harness } from '../test/harness.tsx';
import { UpdateBanner } from './UpdateBanner.tsx';
import { CHECK_INTERVAL_MS, UpdateProvider } from './UpdateProvider.tsx';
import { BANNER_TEXT, BLOCKED_TEXT, FAILED_TEXT, UPDATE, updaterIpc, type UpdaterFake } from './update-test-utils.ts';

afterEach(() => {
  teardownHarness();
  openSessions.reset();
});

const HOME = { name: /Your classes and/ };
const relay: FetchHandler = (r) => (r.path === '/api/status' ? STATUS_OK : { status: 200, body: { items: [], archivedCount: 0 } });
const restartButton = () => screen.getByRole('button', { name: 'Restart now' }) as HTMLButtonElement;

async function home(fake: UpdaterFake, events = false): Promise<Harness> {
  const h = setupHarness({ stored: FIXTURE_KEY, ipc: updaterIpc(fake), events, fetch: relay });
  renderApp();
  await screen.findByRole('heading', HOME);
  return h;
}

/** Only the provider and the banner: no Home polling, so hours of fake time stay cheap. */
async function bare(fake: UpdaterFake): Promise<Harness> {
  const h = setupHarness({ ipc: updaterIpc(fake) });
  render(
    <UpdateProvider>
      <UpdateBanner />
    </UpdateProvider>,
  );
  await act(async () => {});
  return h;
}

describe('US-082-AC1 when the app checks', () => {
  it('US-082-AC1: checks once at launch and again every 6 hours, not sooner', async () => {
    vi.useFakeTimers();
    const h = await bare({ check: null });
    expect(h.ipc('plugin:updater|check')).toHaveLength(1);
    expect(CHECK_INTERVAL_MS).toBe(6 * 60 * 60 * 1000);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS - 1000);
    });
    expect(h.ipc('plugin:updater|check'), 'not before 6 h').toHaveLength(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(h.ipc('plugin:updater|check')).toHaveLength(2);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS);
    });
    expect(h.ipc('plugin:updater|check')).toHaveLength(3);
  });

  it('US-082-AC1: the launch check also runs on Connect (no key stored)', async () => {
    const h = setupHarness({ ipc: updaterIpc({ check: null }) });
    renderApp();
    await screen.findByRole('heading', { name: 'Connect this computer' });
    await waitFor(() => expect(h.ipc('plugin:updater|check')).toHaveLength(1));
  });

  it('US-082-AC1: a failed check shows nothing and the next check still runs', async () => {
    vi.useFakeTimers();
    const fake: UpdaterFake = { check: new Error('error sending request for url (https://github.com/…/latest.json)') };
    const h = await bare(fake);
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    fake.check = UPDATE;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS);
    });
    expect(h.ipc('plugin:updater|check')).toHaveLength(2);
    expect(screen.getByText(BANNER_TEXT)).toBeTruthy();
  });

  it('US-082-AC1: the periodic check stops when the app shell unmounts', async () => {
    vi.useFakeTimers();
    const h = setupHarness({ ipc: updaterIpc({ check: null }) });
    const view = render(
      <UpdateProvider>
        <UpdateBanner />
      </UpdateProvider>,
    );
    await act(async () => {});
    view.unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS * 2);
    });
    expect(h.ipc('plugin:updater|check')).toHaveLength(1);
  });
});

describe('US-082-AC2 the Home banner', () => {
  it('US-082-AC2: an available update shows "Version {v} is ready. Restart to update." with Restart now and Later on Home', async () => {
    await home({ check: UPDATE });
    expect(await screen.findByText(BANNER_TEXT)).toBeTruthy();
    expect(restartButton().disabled).toBe(false);
    expect(screen.getByRole('button', { name: 'Later' })).toBeTruthy();
  });

  it('US-082-AC2: nothing downloads or installs without a click, even across later checks', async () => {
    vi.useFakeTimers();
    const h = await bare({ check: UPDATE });
    expect(screen.getByText(BANNER_TEXT)).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS * 3);
    });
    expect(h.ipc('plugin:updater|check')).toHaveLength(4);
    expect(h.ipc('plugin:updater|download_and_install')).toHaveLength(0);
    expect(h.ipc('plugin:updater|download')).toHaveLength(0);
    expect(h.ipc('plugin:updater|install')).toHaveLength(0);
    expect(h.ipc('app_restart')).toHaveLength(0);
  });

  it('US-082-AC2: Restart now installs that update, then restarts', async () => {
    const h = await home({ check: UPDATE });
    await screen.findByText(BANNER_TEXT);
    fireEvent.click(restartButton());
    await waitFor(() => expect(h.ipc('app_restart')).toHaveLength(1));
    const install = h.ipc('plugin:updater|download_and_install');
    expect(install).toHaveLength(1);
    expect(((install[0] as { args: unknown }).args as { rid: number }).rid).toBe(UPDATE.rid);
    const order = h.log.filter((e) => e.kind === 'ipc' && (e.cmd === 'plugin:updater|download_and_install' || e.cmd === 'app_restart')).map((e) => (e as { cmd: string }).cmd);
    expect(order).toEqual(['plugin:updater|download_and_install', 'app_restart']);
  });

  it('US-082-AC2: a second click while installing installs nothing more', async () => {
    const h = await home({ check: UPDATE, install: 'hang' });
    await screen.findByText(BANNER_TEXT);
    fireEvent.click(restartButton());
    await waitFor(() => expect(h.ipc('plugin:updater|download_and_install')).toHaveLength(1));
    const busy = screen.getByRole('button', { name: /Installing/ }) as HTMLButtonElement;
    expect(busy.disabled).toBe(true);
    fireEvent.click(busy);
    expect(h.ipc('plugin:updater|download_and_install')).toHaveLength(1);
  });

  it('US-082-AC2: Later hides the banner and installs nothing', async () => {
    const h = await home({ check: UPDATE });
    await screen.findByText(BANNER_TEXT);
    fireEvent.click(screen.getByRole('button', { name: 'Later' }));
    expect(screen.queryByText(BANNER_TEXT)).toBeNull();
    expect(h.ipc('plugin:updater|download_and_install')).toHaveLength(0);
    expect(h.ipc('app_restart')).toHaveLength(0);
  });

  it('US-082-AC2: no update, no banner', async () => {
    const h = await home({ check: null });
    await waitFor(() => expect(h.ipc('plugin:updater|check')).toHaveLength(1));
    expect(screen.queryByText(/is ready\. Restart to update/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Restart now' })).toBeNull();
  });
});

describe('US-082-AC3 never while a live screen or fullscreen QR is open', () => {
  it('US-082-AC3: while a live screen is shown, Restart now is disabled with "Finish or leave the live screen first." and a click installs nothing', async () => {
    const h = await home({ check: UPDATE });
    await screen.findByText(BANNER_TEXT);
    act(() => openSessions.setScreen({ itemId: 'itm_class1', open: true }));
    expect(restartButton().disabled).toBe(true);
    expect(screen.getByText(BLOCKED_TEXT)).toBeTruthy();
    expect(restartButton().getAttribute('aria-describedby')).toBe(screen.getByText(BLOCKED_TEXT).id);
    fireEvent.click(restartButton());
    expect(h.ipc('plugin:updater|download_and_install')).toHaveLength(0);
    act(() => openSessions.setScreen(null));
    expect(restartButton().disabled).toBe(false);
    expect(screen.queryByText(BLOCKED_TEXT)).toBeNull();
  });

  it('US-082-AC3: a live screen of a session that is not open blocks too (the screen is what counts)', async () => {
    await home({ check: UPDATE });
    await screen.findByText(BANNER_TEXT);
    act(() => openSessions.setScreen({ itemId: 'itm_class1', open: false }));
    expect(restartButton().disabled).toBe(true);
  });

  it('US-082-AC3: while a QR window is fullscreen, Restart now is disabled; when it leaves fullscreen and closes, it is enabled again', async () => {
    const h = await home({ check: UPDATE }, true);
    await screen.findByText(BANNER_TEXT);
    await act(async () => {
      await emit('qr-fullscreen-changed', { label: 'qr-itm_class1', active: true, monitorName: 'LG TV', strategy: 'a' });
    });
    expect(restartButton().disabled).toBe(true);
    expect(screen.getByText(BLOCKED_TEXT)).toBeTruthy();
    fireEvent.click(restartButton());
    expect(h.ipc('plugin:updater|download_and_install')).toHaveLength(0);
    await act(async () => {
      await emit('qr-fullscreen-changed', { label: 'qr-itm_class1', active: false, strategy: 'a' });
    });
    expect(restartButton().disabled).toBe(false);
  });

  it('US-082-AC3: a fullscreen QR window that closes no longer blocks', async () => {
    await home({ check: UPDATE }, true);
    await screen.findByText(BANNER_TEXT);
    await act(async () => {
      await emit('qr-fullscreen-changed', { label: 'qr-itm_class1', active: true, monitorName: 'LG TV', strategy: 'a' });
    });
    expect(restartButton().disabled).toBe(true);
    await act(async () => {
      await emit('qr-closed', 'qr-itm_class1');
    });
    expect(restartButton().disabled).toBe(false);
  });

  it('US-082-AC3: an open QR window (not fullscreen) also blocks, since restarting would close it', async () => {
    await home({ check: UPDATE });
    await screen.findByText(BANNER_TEXT);
    act(() => openSessions.addQr('itm_class1'));
    expect(restartButton().disabled).toBe(true);
    act(() => openSessions.removeQr('qr-itm_class1'));
    expect(restartButton().disabled).toBe(false);
  });
});

describe('US-082-AC4 a failed install', () => {
  it('US-082-AC4: a signature failure shows the message with a technical line, does not restart, and the app carries on', async () => {
    const h = await home({ check: UPDATE, install: new Error('the signature verification failed') });
    await screen.findByText(BANNER_TEXT);
    fireEvent.click(restartButton());
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(FAILED_TEXT);
    expect(alert.querySelector('.technical')?.textContent).toBe('Update error: the signature verification failed');
    expect(h.ipc('app_restart')).toHaveLength(0);
    expect(screen.queryByText(BANNER_TEXT)).toBeNull();
    // The app carries on: Home is still there and still navigates.
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeTruthy();
  });

  it('US-082-AC4: a download failure shows the same message with its own technical line', async () => {
    await home({ check: UPDATE, install: new Error('error sending request for url') });
    await screen.findByText(BANNER_TEXT);
    fireEvent.click(restartButton());
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(FAILED_TEXT);
    expect(alert.querySelector('.technical')?.textContent).toBe('Update error: error sending request for url');
  });

  it('US-082-AC4: a failure to restart after a good install is reported the same way', async () => {
    const h = setupHarness({
      stored: FIXTURE_KEY,
      fetch: relay,
      ipc: (cmd, args) => (cmd === 'app_restart' ? Promise.reject(new Error('restart refused')) : updaterIpc({ check: UPDATE })(cmd, args)),
    });
    renderApp();
    await screen.findByText(BANNER_TEXT);
    fireEvent.click(restartButton());
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(FAILED_TEXT);
    expect(alert.querySelector('.technical')?.textContent).toBe('Update error: restart refused');
    expect(h.ipc('app_restart')).toHaveLength(1);
  });
});
