import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { openSessions } from '../session/openSessions.ts';
import { FIXTURE_KEY, STATUS_OK, renderApp, setupHarness, teardownHarness, type Harness } from '../test/harness.tsx';
import { BANNER_TEXT, UPDATE, updaterIpc, type UpdaterFake } from '../update/update-test-utils.ts';

afterEach(() => {
  teardownHarness();
  openSessions.reset();
});

async function openSettings(fake: UpdaterFake): Promise<Harness> {
  const h = setupHarness({
    stored: FIXTURE_KEY,
    ipc: updaterIpc(fake),
    fetch: (r) => (r.path === '/api/status' ? STATUS_OK : { status: 200, body: { items: [], archivedCount: 0 } }),
  });
  renderApp();
  await screen.findByRole('heading', { name: /Your classes and/ });
  // The launch check is done before the host gets to Settings.
  await waitFor(() => expect(h.ipc('plugin:updater|check')).toHaveLength(1));
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
  await screen.findByRole('heading', { name: 'Settings' });
  return h;
}
const appSection = () => screen.getByRole('region', { name: 'App' });
const checkButton = () => within(appSection()).getByRole('button', { name: /Check for updates|Checking/ }) as HTMLButtonElement;

describe('US-082-AC5 Settings › App', () => {
  it('US-082-AC5: shows the app version and a Check for updates button', async () => {
    await openSettings({ check: null });
    expect(await within(appSection()).findByText('Version 9.9.9')).toBeTruthy();
    expect(checkButton().textContent).toBe('Check for updates');
  });

  it('US-082-AC5: Check for updates with nothing newer reports "You\'re up to date."', async () => {
    const h = await openSettings({ check: null });
    expect(within(appSection()).queryByText("You're up to date.")).toBeNull();
    fireEvent.click(checkButton());
    expect(await within(appSection()).findByText("You're up to date.")).toBeTruthy();
    expect(h.ipc('plugin:updater|check')).toHaveLength(2);
    expect(h.ipc('plugin:updater|download_and_install')).toHaveLength(0);
  });

  it('US-082-AC5: Check for updates with a newer version shows the banner (here and on Home), and installs nothing', async () => {
    const fake: UpdaterFake = { check: null };
    const h = await openSettings(fake);
    fake.check = UPDATE;
    fireEvent.click(checkButton());
    expect(await within(appSection()).findByText(BANNER_TEXT)).toBeTruthy();
    expect(within(appSection()).queryByText("You're up to date.")).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Back to home' }));
    await screen.findByRole('heading', { name: /Your classes and/ });
    expect(screen.getByText(BANNER_TEXT)).toBeTruthy();
    expect(h.ipc('plugin:updater|download_and_install')).toHaveLength(0);
  });

  it('US-082-AC5: an update dismissed with Later on Home comes back when the host checks in Settings', async () => {
    const h = setupHarness({
      stored: FIXTURE_KEY,
      ipc: updaterIpc({ check: UPDATE }),
      fetch: (r) => (r.path === '/api/status' ? STATUS_OK : { status: 200, body: { items: [], archivedCount: 0 } }),
    });
    renderApp();
    await screen.findByText(BANNER_TEXT);
    fireEvent.click(screen.getByRole('button', { name: 'Later' }));
    expect(screen.queryByText(BANNER_TEXT)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    await screen.findByRole('heading', { name: 'Settings' });
    fireEvent.click(checkButton());
    expect(await within(appSection()).findByText(BANNER_TEXT)).toBeTruthy();
    expect(h.ipc('plugin:updater|download_and_install')).toHaveLength(0);
  });

  it('US-082-AC5: while checking the button says Checking… and is disabled; a failed check says so with a technical line', async () => {
    let release: (v: unknown) => void = () => {};
    const fake: UpdaterFake = { check: null };
    const h = setupHarness({
      stored: FIXTURE_KEY,
      fetch: (r) => (r.path === '/api/status' ? STATUS_OK : { status: 200, body: { items: [], archivedCount: 0 } }),
      ipc: (cmd, args) => {
        if (cmd === 'plugin:updater|check' && fake.check instanceof Error) {
          const err = fake.check;
          return new Promise((_res, rej) => (release = () => rej(err)));
        }
        return updaterIpc(fake)(cmd, args);
      },
    });
    renderApp();
    await screen.findByRole('heading', { name: /Your classes and/ });
    await waitFor(() => expect(h.ipc('plugin:updater|check')).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    await screen.findByRole('heading', { name: 'Settings' });
    fake.check = new Error('error sending request for url');
    fireEvent.click(checkButton());
    await waitFor(() => expect(checkButton().textContent).toBe('Checking…'));
    expect(checkButton().disabled).toBe(true);
    fireEvent.click(checkButton());
    expect(h.ipc('plugin:updater|check')).toHaveLength(2);
    await act(async () => release(undefined));
    const alert = await within(appSection()).findByRole('alert');
    expect(alert.textContent).toContain("Couldn't check for updates. Try again later.");
    expect(alert.querySelector('.technical')?.textContent).toBe('Update error: error sending request for url');
    expect(checkButton().disabled).toBe(false);
    expect(within(appSection()).queryByText("You're up to date.")).toBeNull();
  });
});
