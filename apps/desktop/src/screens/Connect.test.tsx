import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FIXTURE_DISPLAY, FIXTURE_KEY, errorBody, renderApp, setupHarness, teardownHarness, type FetchHandler } from '../test/harness.tsx';

afterEach(teardownHarness);

const UNREACHABLE = "Can't reach the server. Check this computer's internet connection, then try again.";
const NOT_FOUND = 'That key was not found. Check for typos. Keys have 16 letters and numbers.';
const HELPER = 'Find it on your other computer: Settings, Workspace, Copy key.';
const WARNING = 'Anyone with this key can see and edit your classes, events and responses. Do not share it with your audience.';

async function openConnect(fetch?: FetchHandler) {
  const h = setupHarness({ stored: null, fetch });
  renderApp();
  await screen.findByRole('heading', { name: 'Connect this computer' });
  return h;
}

const keyField = () => screen.getByLabelText('Workspace key') as HTMLInputElement;
const connectButton = () => screen.getByRole('button', { name: /^(Connect|Connecting…)$/ }) as HTMLButtonElement;
/** Types one character at a time, as a person would (each keystroke is a change event on the current value). */
function type(text: string) {
  for (const ch of text) fireEvent.change(keyField(), { target: { value: keyField().value + ch } });
}

describe('Connect · I have a key', () => {
  it('US-003-AC1: typing k7qm4 shows K7QM-4', async () => {
    await openConnect();
    type('k7qm4');
    expect(keyField().value).toBe('K7QM-4');
  });

  it('US-003-AC2: Connect is disabled after 15 valid characters and enabled after the 16th', async () => {
    await openConnect();
    expect(connectButton().disabled).toBe(true);
    type('K7QM4TX9WR2D8HN');
    expect(connectButton().disabled).toBe(true);
    type('B');
    expect(connectButton().disabled).toBe(false);
  });

  it('US-003-AC3: pasting k7qm 4tx9 wr2d 8hnb shows the formatted key and enables Connect', async () => {
    await openConnect();
    fireEvent.change(keyField(), { target: { value: 'k7qm 4tx9 wr2d 8hnb' } });
    expect(keyField().value).toBe(FIXTURE_DISPLAY);
    expect(connectButton().disabled).toBe(false);
  });

  it('US-003-AC4: U or ! adds nothing and shows the message for 3 seconds', async () => {
    await openConnect();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    type('K7Q');
    type('U');
    expect(keyField().value).toBe('K7Q');
    expect(screen.getByText("That character can't be in a key.")).toBeTruthy();
    act(() => vi.advanceTimersByTime(2_900));
    expect(screen.queryByText("That character can't be in a key.")).not.toBeNull();
    type('!');
    expect(keyField().value).toBe('K7Q');
    act(() => vi.advanceTimersByTime(2_900));
    // the second bad character restarted the 3 s
    expect(screen.queryByText("That character can't be in a key.")).not.toBeNull();
    act(() => vi.advanceTimersByTime(200));
    expect(screen.queryByText("That character can't be in a key.")).toBeNull();
  });

  it('US-003-AC5: a 17th valid character is not added', async () => {
    await openConnect();
    type('K7QM4TX9WR2D8HNB');
    type('7');
    expect(keyField().value).toBe(FIXTURE_DISPLAY);
  });

  it('US-003-AC6: typing O shows 0; I or L shows 1', async () => {
    await openConnect();
    type('O');
    expect(keyField().value).toBe('0');
    type('I');
    type('L');
    expect(keyField().value).toBe('011');
  });

  it('US-002-AC2: entering the fixture key and pressing Connect sends the normalised key once, stores it on 200 and opens Home', async () => {
    const h = await openConnect(() => ({ status: 200, body: { ok: true } }));
    fireEvent.change(keyField(), { target: { value: FIXTURE_DISPLAY } });
    fireEvent.click(connectButton());
    await screen.findByRole('heading', { name: /Your classes and/ });
    expect(h.requests().filter((r) => r.path.startsWith('/api/workspace')).map((r) => [r.method, r.path, r.auth])).toEqual([['GET', '/api/workspace/verify', `Bearer ${FIXTURE_KEY}`]]);
    expect(h.ipc('key_set').map((e) => e.kind === 'ipc' && e.args)).toEqual([{ key: FIXTURE_KEY }]);
    expect(h.store.get('workspace-key')).toBe(FIXTURE_KEY);
  });

  it('US-004-AC2: after a successful connect localStorage and sessionStorage hold no form of the key', async () => {
    await openConnect(() => ({ status: 200, body: { ok: true } }));
    fireEvent.change(keyField(), { target: { value: FIXTURE_DISPLAY } });
    fireEvent.click(connectButton());
    await screen.findByRole('heading', { name: /Your classes and/ });
    const dump = (s: Storage) => Array.from({ length: s.length }, (_, i) => `${s.key(i)}=${s.getItem(s.key(i)!)}`).join('\n');
    for (const s of [localStorage, sessionStorage]) {
      expect(dump(s)).not.toContain(FIXTURE_KEY);
      expect(dump(s)).not.toContain(FIXTURE_DISPLAY);
    }
    // jsdom has no IndexedDB; the Playwright test e2e/desktop/connect.spec.ts inspects it in WebKit and Chromium.
    expect(location.href).not.toContain(FIXTURE_KEY);
  });

  it('US-002-AC3: on 401 the field shows the error and helper, nothing is stored, the typed value stays', async () => {
    const h = await openConnect(() => ({ status: 401, body: errorBody('KEY_INVALID') }));
    fireEvent.change(keyField(), { target: { value: FIXTURE_DISPLAY } });
    fireEvent.click(connectButton());
    expect((await screen.findByRole('alert')).textContent).toContain(NOT_FOUND);
    expect(screen.getByText(HELPER)).toBeTruthy();
    expect(h.ipc('key_set')).toEqual([]);
    expect(h.store.size).toBe(0);
    expect(keyField().value).toBe(FIXTURE_DISPLAY);
    expect(keyField().getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('heading', { name: 'Connect this computer' })).toBeTruthy();
  });

  it('US-002-AC4: on 429 the field shows the rate-limit message', async () => {
    const h = await openConnect(() => ({ status: 429, body: errorBody('KEY_RATE_LIMITED') }));
    fireEvent.change(keyField(), { target: { value: FIXTURE_DISPLAY } });
    fireEvent.click(connectButton());
    expect((await screen.findByRole('alert')).textContent).toContain('Too many tries from this network. Wait 10 minutes, then try again.');
    expect(h.store.size).toBe(0);
  });

  it('US-002-AC5: relay unreachable shows the US-001-AC7 message and technical line', async () => {
    const h = await openConnect(() => 'network');
    fireEvent.change(keyField(), { target: { value: FIXTURE_DISPLAY } });
    fireEvent.click(connectButton());
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(UNREACHABLE);
    expect(alert.textContent).toContain('Error: Failed to fetch from localhost:8787');
    expect(h.store.size).toBe(0);
  });

  it('US-002-AC6: while in flight the button reads Connecting… and further presses send nothing', async () => {
    let release: (r: { status: number; body: unknown }) => void = () => {};
    const h = await openConnect(() => new Promise((r) => (release = r)));
    fireEvent.change(keyField(), { target: { value: FIXTURE_DISPLAY } });
    fireEvent.click(connectButton());
    await waitFor(() => expect(connectButton().textContent).toBe('Connecting…'));
    fireEvent.click(connectButton());
    fireEvent.click(connectButton());
    fireEvent.keyDown(keyField(), { key: 'Enter' });
    expect(h.requests()).toHaveLength(1);
    expect(connectButton().disabled).toBe(true);
    release({ status: 200, body: { ok: true } });
    await screen.findByRole('heading', { name: /Your classes and/ });
    expect(h.requests().filter((r) => r.path.startsWith('/api/workspace'))).toHaveLength(1);
  });
});

describe('Connect · Start a new workspace', () => {
  async function openNew(fetch?: FetchHandler) {
    const h = await openConnect(fetch);
    fireEvent.click(screen.getByRole('tab', { name: 'Start a new workspace' }));
    return h;
  }
  const createButton = () => screen.getByRole('button', { name: /^(Create workspace|Creating…)$/ }) as HTMLButtonElement;

  it('US-001-AC2: generates the key with crypto.getRandomValues, sends it, and on 201 shows it formatted with Copy and the warning', async () => {
    const spy = vi.spyOn(crypto, 'getRandomValues');
    const h = await openNew(() => ({ status: 201, body: { ok: true } }));
    expect(h.requests()).toEqual([]);
    fireEvent.click(createButton());
    await screen.findByText(WARNING);
    expect(spy).toHaveBeenCalled();
    const sent = h.requests()[0]!;
    expect([sent.method, sent.path, sent.auth]).toEqual(['POST', '/api/workspace', null]);
    const key = (sent.body as { key: string }).key;
    expect(key).toMatch(/^[0-9A-HJKMNP-TV-Z]{16}$/);
    expect(screen.getByTestId('new-key').textContent).toBe(key.match(/.{4}/g)!.join('-'));
    expect(screen.getByRole('button', { name: 'Copy key' })).toBeTruthy();
    expect(h.store.size).toBe(0);
  });

  it('US-001-AC3: Start stays disabled until "I have saved my key" is ticked; unticking disables it again', async () => {
    await openNew(() => ({ status: 201, body: {} }));
    fireEvent.click(createButton());
    const start = (await screen.findByRole('button', { name: 'Start' })) as HTMLButtonElement;
    const box = screen.getByRole('checkbox', { name: 'I have saved my key' });
    expect(start.disabled).toBe(true);
    fireEvent.click(box);
    expect(start.disabled).toBe(false);
    fireEvent.click(box);
    expect(start.disabled).toBe(true);
  });

  it('US-001-AC4: Copy puts the formatted key on the clipboard and reads Copied for 2 seconds', async () => {
    const h = await openNew(() => ({ status: 201, body: {} }));
    fireEvent.click(createButton());
    const copy = await screen.findByRole('button', { name: 'Copy key' });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fireEvent.click(copy);
    await screen.findByRole('button', { name: 'Copied' });
    const shown = screen.getByTestId('new-key').textContent;
    expect(h.ipc('plugin:clipboard-manager|write_text').map((e) => e.kind === 'ipc' && e.args)).toEqual([{ text: shown }]);
    act(() => vi.advanceTimersByTime(1_900));
    expect(screen.queryByRole('button', { name: 'Copied' })).not.toBeNull();
    act(() => vi.advanceTimersByTime(100));
    expect(screen.queryByRole('button', { name: 'Copy key' })).not.toBeNull();
  });

  it('US-001-AC5: pressing Start stores the key and opens Home', async () => {
    const h = await openNew(() => ({ status: 201, body: {} }));
    fireEvent.click(createButton());
    await screen.findByText(WARNING);
    const sentKey = (h.requests()[0]!.body as { key: string }).key;
    expect(h.ipc('key_set')).toEqual([]);
    fireEvent.click(screen.getByRole('checkbox', { name: 'I have saved my key' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByRole('heading', { name: /Your classes and/ });
    expect(h.store.get('workspace-key')).toBe(sentKey);
  });

  it('US-001-AC6: after a failure with no response, pressing again resends the same key; 200 counts as success', async () => {
    let n = 0;
    const h = await openNew(() => (++n === 1 ? 'network' : { status: 200, body: { ok: true } }));
    fireEvent.click(createButton());
    await screen.findByRole('alert');
    fireEvent.click(createButton());
    await screen.findByText(WARNING);
    const [a, b] = h.requests();
    expect(a!.body).toEqual(b!.body);
    expect(h.requests()).toHaveLength(2);
  });

  it('US-001-AC6: switching tabs and back keeps the same key in memory', async () => {
    let n = 0;
    const h = await openNew(() => (++n === 1 ? 'network' : { status: 201, body: {} }));
    fireEvent.click(createButton());
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('tab', { name: 'I have a key' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Start a new workspace' }));
    fireEvent.click(createButton());
    await screen.findByText(WARNING);
    expect(h.requests()[0]!.body).toEqual(h.requests()[1]!.body);
  });

  it('US-001-AC7: relay unreachable shows the message and the technical line; nothing is stored', async () => {
    const h = await openNew(() => 'network');
    fireEvent.click(createButton());
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(UNREACHABLE);
    expect(alert.textContent).toContain('Error: Failed to fetch from localhost:8787');
    expect(h.ipc('key_set')).toEqual([]);
    expect(h.ipc('key_pending_set')).toEqual([]);
    expect(h.store.size).toBe(0);
    expect(screen.queryByText(WARNING)).toBeNull();
  });

  it('US-011-AC3: on 409 Connect shows the message and switches to the I have a key tab', async () => {
    const h = await openNew(() => ({ status: 409, body: errorBody('WORKSPACE_EXISTS') }));
    fireEvent.click(createButton());
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain("This server already has a workspace. Choose 'I have a key' and enter its key.");
    expect(screen.getByRole('tab', { name: 'I have a key' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByLabelText('Workspace key')).toBeTruthy();
    expect(h.store.size).toBe(0);
  });

  it('US-001-AC2: Create is not sent twice while in flight', async () => {
    let release: (r: { status: number }) => void = () => {};
    const h = await openNew(() => new Promise((r) => (release = r)));
    fireEvent.click(createButton());
    await waitFor(() => expect(createButton().textContent).toBe('Creating…'));
    fireEvent.click(createButton());
    expect(h.requests()).toHaveLength(1);
    release({ status: 201 });
    await screen.findByText(WARNING);
  });
});

describe('Connect · board text', () => {
  it('US-086-AC3: no text starting "Preview:" on Connect (both tabs)', async () => {
    await openConnect();
    expect(document.body.textContent).not.toMatch(/Preview:/);
    fireEvent.click(screen.getByRole('tab', { name: 'Start a new workspace' }));
    expect(document.body.textContent).not.toMatch(/Preview:/);
  });
});
