import { emit } from '@tauri-apps/api/event';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { openSessions } from '../session/openSessions.ts';
import { errorBody, teardownHarness, type FetchReply } from '../test/harness.tsx';
import { EVENT, advance, card, cards, deferred, formState, liveNever, openEventCard, puts, type } from './builder-test-utils.ts';

afterEach(() => {
  teardownHarness();
  openSessions.reset();
});

const startBtn = () => screen.getByRole('button', { name: /Start collecting responses|Starting…/ }) as HTMLButtonElement;
const title = () => screen.getByRole('textbox', { name: 'Form title' }) as HTMLInputElement;
const startPosts = (h: Parameters<typeof puts>[0]) => h.requests().filter((r) => r.method === 'POST' && r.path.endsWith('/session/start'));

describe('US-021 start from the builder', () => {
  it('US-021-AC4: "Start collecting responses" starts the session and opens Event live', async () => {
    const fs = formState();
    const { h, ev } = await openEventCard(fs);
    expect(screen.queryByText('Collecting responses')).toBeNull();
    fireEvent.click(startBtn());
    expect(await screen.findByText('Collecting responses')).toBeTruthy();
    expect(startPosts(h)).toHaveLength(1);
    expect(startPosts(h)[0]!.path).toBe(`/api/items/${EVENT.id}/session/start`);
    expect(ev.open).toBe(true);
    expect(screen.queryByRole('textbox', { name: 'Form title' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Stop session' })).toBeTruthy();
  });

  it('US-021-AC4: while starting the button reads "Starting…" and is disabled; a second press sends nothing', async () => {
    const fs = formState();
    const gate = deferred<FetchReply>();
    fs.holdStart = () => gate.promise;
    const { h } = await openEventCard(fs);
    fireEvent.click(startBtn());
    await advance(0);
    expect(startBtn().textContent).toContain('Starting…');
    expect(startBtn().disabled).toBe(true);
    fireEvent.click(startBtn());
    expect(startPosts(h)).toHaveLength(1);
    fs.holdStart = undefined;
    await act(async () => gate.resolve({ status: 200, body: { sitting: { id: 'st_x', startedAt: 0, stoppedAt: null, stopReason: null, tabTitle: 'x' } } }));
  });

  it('US-021-AC4: an edit still waiting to be saved goes out first, then the session starts', async () => {
    const fs = formState();
    const { h } = await openEventCard(fs);
    type(title(), 'Typed just now');
    fireEvent.click(startBtn());
    await screen.findByText('Collecting responses');
    const order = h.requests().filter((r) => r.method !== 'GET').map((r) => `${r.method} ${r.path.split('/').slice(-1)[0]}`);
    expect(order.slice(0, 2)).toEqual(['PUT form', 'POST start']);
    expect((puts(h)[0]!.body as { title: string }).title).toBe('Typed just now');
  });

  it('US-021-AC4: if that save fails the session does not start and the screen says why', async () => {
    const fs = formState();
    fs.holdPut = () => ({ status: 500, body: errorBody('INTERNAL', 'Something went wrong.') });
    const { h } = await openEventCard(fs);
    type(title(), 'Typed just now');
    fireEvent.click(startBtn());
    expect((await screen.findByRole('alert')).textContent).toBe('Changes not saved yet. Try again in a moment.');
    expect(startPosts(h)).toHaveLength(0);
    expect(title().value).toBe('Typed just now');
    expect(startBtn().disabled).toBe(false);
  });

  it('US-021-AC5: FORM_EMPTY shows the relay message next to the button and highlights no question', async () => {
    const fs = formState();
    fs.holdStart = () => ({ status: 422, body: errorBody('FORM_EMPTY', 'Add at least one question before starting.') });
    await openEventCard(fs);
    fireEvent.click(startBtn());
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Add at least one question before starting.');
    expect(alert.parentElement!.contains(startBtn())).toBe(true);
    expect(document.querySelector('[data-invalid="true"]')).toBeNull();
    expect(startBtn().disabled).toBe(false);
  });

  it('US-021-AC5: FORM_INVALID shows the message next to the button and highlights the first invalid question', async () => {
    const fs = formState();
    fs.holdStart = () => ({
      status: 422,
      body: { error: { code: 'FORM_INVALID', message: 'Fix the highlighted question before starting.', detail: { questionIndex: 2, rule: 'text_empty' } } },
    });
    await openEventCard(fs);
    fireEvent.click(startBtn());
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Fix the highlighted question before starting.');
    expect(alert.parentElement!.contains(startBtn())).toBe(true);
    const marked = cards().map((c, i) => [i + 1, c.getAttribute('data-invalid')] as const).filter(([, v]) => v === 'true');
    expect(marked).toEqual([[3, 'true']]);
    expect((within(card(3)).getByRole('textbox', { name: 'Question text' }) as HTMLInputElement).value).toBe('Which parts did you attend?');
    // The next edit clears the highlight.
    type(title(), 'Fixed');
    expect(document.querySelector('[data-invalid="true"]')).toBeNull();
  });

  it('US-021-AC5: an index the form does not have highlights nothing', async () => {
    const fs = formState();
    fs.holdStart = () => ({ status: 422, body: { error: { code: 'FORM_INVALID', message: 'Fix the highlighted question before starting.', detail: { questionIndex: 99, rule: 'x' } } } });
    await openEventCard(fs);
    fireEvent.click(startBtn());
    await screen.findByRole('alert');
    expect(document.querySelector('[data-invalid="true"]')).toBeNull();
  });
});

describe('event builder: carried items', () => {
  it('US-077-AC2: with the server unreachable, Start collecting responses is disabled with "Needs a connection to the server."', async () => {
    const { ev } = await openEventCard(formState(), { ev: liveNever() });
    expect(startBtn().disabled).toBe(false);
    ev.offline = true;
    await advance(10_500);
    await screen.findByText(/Can't reach the server\./);
    expect(startBtn().disabled).toBe(true);
    expect(startBtn().title).toBe('Needs a connection to the server.');
  });

  it('US-037-AC3: while a QR window is fullscreen the builder shows "QR fullscreen on <display> · Exit"', async () => {
    await openEventCard(formState());
    expect(screen.queryByText(/QR fullscreen on/)).toBeNull();
    await act(async () => {
      await emit('qr-fullscreen-changed', { label: `qr-${EVENT.id}`, active: true, monitorName: 'Projector', strategy: 'a' });
    });
    expect(document.querySelector('.qr-chip')!.textContent).toBe('QR fullscreen on Projector · Exit');
  });
});
