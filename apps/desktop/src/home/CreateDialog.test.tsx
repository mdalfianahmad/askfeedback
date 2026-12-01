import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { errorBody, FIXTURE_KEY, renderApp, setupHarness, teardownHarness, type FetchReply } from '../test/harness.tsx';
import { items, relay, relayState, toApi } from './home-test-utils.ts';

afterEach(teardownHarness);

const created = (kind: 'class' | 'event', name: string) => toApi({ ...items[2]!, id: 'it_new00000000000000001', kind, name, code: 'NW4K7Q', status: 'not_open' });

async function openDialog(custom?: (body: { kind: string; name: string }) => FetchReply | Promise<FetchReply>) {
  const state = relayState();
  // Like the relay: a created item is listed from then on.
  const reply = custom ?? ((b: { kind: string; name: string }): FetchReply => {
    const item = created(b.kind as 'class', b.name);
    state.items.push(item);
    return { status: 201, body: item };
  });
  const base = relay(state);
  const h = setupHarness({
    stored: FIXTURE_KEY,
    fetch: (req) => (req.method === 'POST' && req.path === '/api/items' ? reply(req.body as { kind: string; name: string }) : base(req)),
  });
  renderApp();
  await screen.findByText(items[0]!.name);
  fireEvent.click(screen.getByRole('button', { name: 'New' }));
  const dialog = await screen.findByRole('dialog', { name: 'New class or event' });
  return { h, dialog, state };
}
const nameField = () => screen.getByLabelText('Name') as HTMLInputElement;
const createBtn = () => screen.getByRole('button', { name: 'Create' }) as HTMLButtonElement;
const posts = (h: ReturnType<typeof setupHarness>) => h.requests().filter((r) => r.method === 'POST' && r.path === '/api/items');

describe('Create dialog', () => {
  it('US-013-AC1: New opens the dialog with Class selected and the Name field focused', async () => {
    await openDialog();
    expect(screen.getByRole('button', { name: /^Class/ }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: /^Event/ }).getAttribute('aria-pressed')).toBe('false');
    expect(document.activeElement).toBe(nameField());
  });

  it('US-013-AC2: Create is disabled while the trimmed name is empty', async () => {
    await openDialog();
    expect(createBtn().disabled).toBe(true);
    fireEvent.change(nameField(), { target: { value: '   ' } });
    expect(createBtn().disabled).toBe(true);
    fireEvent.change(nameField(), { target: { value: ' Contracts ' } });
    expect(createBtn().disabled).toBe(false);
  });

  it('US-013-AC6: a created class opens its class screen with the trimmed name, and Home lists it', async () => {
    const { h } = await openDialog();
    fireEvent.change(nameField(), { target: { value: '  New Seminar  ' } });
    fireEvent.click(createBtn());
    expect((await screen.findByTestId('screen-name')).textContent).toBe('Class');
    expect(posts(h).map((r) => r.body)).toEqual([{ kind: 'class', name: 'New Seminar' }]);
    fireEvent.click(screen.getByRole('link', { name: 'All classes and events' }));
    await screen.findByText('New Seminar');
  });

  it('US-013-AC6: a created event opens its builder', async () => {
    await openDialog();
    fireEvent.click(screen.getByRole('button', { name: /^Event/ }));
    fireEvent.change(nameField(), { target: { value: 'Iftar Night' } });
    fireEvent.click(createBtn());
    expect((await screen.findByTestId('screen-name')).textContent).toBe('Event builder');
  });

  it('US-013-AC7: Create is disabled while the request is in flight and a double-click sends one request', async () => {
    let release: (r: FetchReply) => void = () => {};
    const { h } = await openDialog(() => new Promise<FetchReply>((r) => (release = r)));
    fireEvent.change(nameField(), { target: { value: 'Once' } });
    fireEvent.click(createBtn());
    fireEvent.click(createBtn());
    fireEvent.doubleClick(createBtn());
    await waitFor(() => expect(createBtn().disabled).toBe(true));
    expect(posts(h)).toHaveLength(1);
    release({ status: 201, body: created('class', 'Once') });
    await screen.findByTestId('screen-name');
    expect(posts(h)).toHaveLength(1);
  });

  it('US-013-AC8: Cancel closes the dialog without a request', async () => {
    const { h } = await openDialog();
    fireEvent.change(nameField(), { target: { value: 'Never sent' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(posts(h)).toHaveLength(0);
  });

  it('US-013-AC8: Esc closes the dialog without a request', async () => {
    const { h, dialog } = await openDialog();
    fireEvent.change(nameField(), { target: { value: 'Never sent' } });
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(posts(h)).toHaveLength(0);
  });
});

describe('Create dialog name rules', () => {
  it('US-014-AC3: the Name field stops accepting input at 80 code points', async () => {
    await openDialog();
    fireEvent.change(nameField(), { target: { value: '😀'.repeat(90) } });
    expect([...nameField().value]).toHaveLength(80);
    fireEvent.change(nameField(), { target: { value: 'a'.repeat(81) } });
    expect(nameField().value).toBe('a'.repeat(80));
  });

  it('US-014-AC3: the counter shows from 70 code points and not before', async () => {
    await openDialog();
    fireEvent.change(nameField(), { target: { value: 'a'.repeat(69) } });
    expect(screen.queryByTestId('name-counter')).toBeNull();
    fireEvent.change(nameField(), { target: { value: 'a'.repeat(70) } });
    expect(screen.getByTestId('name-counter').textContent).toBe('70 / 80');
    fireEvent.change(nameField(), { target: { value: 'a'.repeat(80) } });
    expect(screen.getByTestId('name-counter').textContent).toBe('80 / 80');
  });

  it('US-014-AC4: a 409 message shows under the field and the dialog stays open with the text', async () => {
    await openDialog(() => ({ status: 409, body: errorBody('NAME_TAKEN', 'A class with this name already exists.') }));
    fireEvent.change(nameField(), { target: { value: 'Business Law, Thursday' } });
    fireEvent.click(createBtn());
    const msg = await screen.findByText('A class with this name already exists.');
    expect(msg.closest('[role="dialog"]')).not.toBeNull();
    expect(nameField().value).toBe('Business Law, Thursday');
    expect(createBtn().disabled).toBe(false);
  });

  it('US-014-AC4: a 422 message shows under the field and the dialog stays open', async () => {
    await openDialog(() => ({ status: 422, body: errorBody('VALIDATION', 'Names are 1 to 80 characters.') }));
    fireEvent.change(nameField(), { target: { value: 'x' } });
    fireEvent.click(createBtn());
    expect(await screen.findByText('Names are 1 to 80 characters.')).toBeTruthy();
    expect(within(screen.getByRole('dialog')).getByLabelText('Name')).toBeTruthy();
  });
});
