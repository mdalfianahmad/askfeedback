import { emit } from '@tauri-apps/api/event';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openSessions } from '../session/openSessions.ts';
import { errorBody, teardownHarness } from '../test/harness.tsx';
import { MIN, OPEN_EVENT, TEST_NOW, advance, deferred, formState, liveOpen, liveStopped, openEventCard, sittingOne, type EventLiveState } from './builder-test-utils.ts';

afterEach(() => {
  teardownHarness();
  openSessions.reset();
  vi.unstubAllGlobals();
});

async function openLive(ev: EventLiveState = liveOpen()) {
  const r = await openEventCard(formState({}, OPEN_EVENT), { item: OPEN_EVENT, ev, wait: 'live' });
  // The first poll answers before the screen is shown as loaded.
  await screen.findByTestId('respondent-count');
  return { ...r, ev };
}
const count = () => screen.getByTestId('respondent-count').textContent;
const POLL = 2100;
const STOPPED_TEXT = 'Session stopped. Phones that scan the QR code see “Not open right now”. Responses already received stay in the spreadsheet.';

describe('US-050 event live: status, buttons and stopped state', () => {
  it('US-050-AC1: open reads "Collecting responses" with a pulsing dot, and the button is "Stop session" outlined in brick', async () => {
    await openLive();
    expect(screen.getByText('Collecting responses')).toBeTruthy();
    expect(document.querySelector('.pulse-dot')).toBeTruthy();
    const stop = screen.getByRole('button', { name: 'Stop session' }) as HTMLButtonElement;
    expect(stop.style.borderColor).toBe('rgb(121, 38, 25)');
    expect(screen.getByTestId('kind-tag').textContent).toBe('EVENT');
  });

  it('US-050-AC1: Stop reads "Stopping…" while it runs, then the stopped banner shows and the last count stays', async () => {
    const gate = deferred<{ status: number; body: unknown }>();
    const { ev } = await openLive();
    ev.holdStop = () => gate.promise;
    fireEvent.click(screen.getByRole('button', { name: 'Stop session' }));
    const busy = (await screen.findByRole('button', { name: 'Stopping…' })) as HTMLButtonElement;
    expect(busy.disabled).toBe(true);
    ev.holdStop = undefined;
    ev.open = false;
    ev.sitting = { ...sittingOne, stoppedAt: TEST_NOW + 40 * MIN, stopReason: 'host' };
    await act(async () => gate.resolve({ status: 200, body: {} }));
    expect(await screen.findByText(STOPPED_TEXT)).toBeTruthy();
    expect(screen.getByText('Stopped')).toBeTruthy();
    expect(count()).toBe('38');
    const start = screen.getByRole('button', { name: 'Start session' }) as HTMLButtonElement;
    expect(start.style.background).toBe('rgb(20, 107, 58)');
  });

  it('US-050-AC1: Start is green; it reads "Starting…" and is disabled while it runs; then the status is "Collecting responses"', async () => {
    const gate = deferred<{ status: number; body: unknown }>();
    const fs = formState({}, OPEN_EVENT);
    fs.holdStart = () => gate.promise;
    const ev = liveStopped();
    await openEventCard(fs, { item: OPEN_EVENT, ev, wait: 'live' });
    await screen.findByText(STOPPED_TEXT);
    fireEvent.click(screen.getByRole('button', { name: 'Start session' }));
    const busy = (await screen.findByRole('button', { name: 'Starting…' })) as HTMLButtonElement;
    expect(busy.disabled).toBe(true);
    fs.holdStart = undefined;
    ev.open = true;
    ev.sitting = ev.nextSitting;
    ev.count = 0;
    ev.lastAt = null;
    await act(async () => gate.resolve({ status: 200, body: { sitting: ev.nextSitting } }));
    expect(await screen.findByRole('button', { name: 'Stop session' })).toBeTruthy();
    expect(screen.getByText('Collecting responses')).toBeTruthy();
    expect(screen.queryByText(STOPPED_TEXT)).toBeNull();
  });

  it('US-050-AC1: a Start that fails shows the message and the button comes back', async () => {
    const fs = formState({}, OPEN_EVENT);
    fs.holdStart = () => ({ status: 422, body: errorBody('FORM_EMPTY', 'Add at least one question before starting.') });
    await openEventCard(fs, { item: OPEN_EVENT, ev: liveStopped(), wait: 'live' });
    await screen.findByText(STOPPED_TEXT);
    fireEvent.click(screen.getByRole('button', { name: 'Start session' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Add at least one question before starting.');
    expect((screen.getByRole('button', { name: 'Start session' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('US-050-AC2: stopped shows the board banner text exactly, and the count stays', async () => {
    await openLive(liveStopped());
    const banner = await screen.findByText(STOPPED_TEXT);
    expect(banner.closest('[role="status"]')).toBeTruthy();
    expect(count()).toBe('38');
    expect(screen.queryByText('Collecting responses')).toBeNull();
  });

  it('US-050-AC2: a session that stopped by itself says so, then the same board text', async () => {
    await openLive(liveStopped({ sitting: { ...sittingOne, stoppedAt: TEST_NOW + 12 * 60 * MIN, stopReason: 'auto' } }));
    const banner = await screen.findByText(/This session stopped automatically after 12 hours\./);
    expect(banner.closest('[role="status"]')!.textContent).toContain('Responses already received stay in the spreadsheet.');
    expect(banner.closest('[role="status"]')!.textContent).not.toContain('Questions already received');
  });

  it('US-050-AC2: no banner while open', async () => {
    await openLive();
    expect(screen.queryByText(/Session stopped\./)).toBeNull();
  });

  it('US-050-AC3: Show QR code opens the event QR window; Open spreadsheet and Edit questions are on the screen', async () => {
    const { h } = await openLive();
    fireEvent.click(screen.getByRole('button', { name: /Show QR code/ }));
    await vi.waitFor(() => expect(h.ipc('qr_open')).toHaveLength(1));
    expect((h.ipc('qr_open')[0] as { args: Record<string, unknown> }).args).toMatchObject({ itemId: OPEN_EVENT.id, kind: 'event', name: 'Annual Community Dinner', url: 'http://localhost:8787/f/RT8W3H' });
    expect(screen.getByRole('button', { name: 'Edit questions' })).toBeTruthy();
    const sheet = screen.getByRole('button', { name: 'Open spreadsheet' }) as HTMLButtonElement;
    expect(sheet.disabled).toBe(false);
    fireEvent.click(sheet);
    await vi.waitFor(() => expect(h.ipc('plugin:opener|open_url')).toHaveLength(1));
    expect((h.ipc('plugin:opener|open_url')[0] as { args: unknown }).args).toEqual({ url: 'https://docs.google.com/spreadsheets/d/secret-sheet-id' });
  });
});

describe('US-046 Edit questions', () => {
  it('US-046-AC3: while open, Edit questions is disabled with the tooltip "Stop the session to edit questions." and does nothing', async () => {
    await openLive();
    const edit = screen.getByRole('button', { name: 'Edit questions' }) as HTMLButtonElement;
    expect(edit.disabled).toBe(true);
    expect(edit.title).toBe('Stop the session to edit questions.');
    fireEvent.click(edit);
    expect(screen.queryByRole('textbox', { name: 'Form title' })).toBeNull();
  });

  it('US-046-AC3: when stopped, Edit questions has no tooltip and opens the builder', async () => {
    await openLive(liveStopped());
    await screen.findByText(STOPPED_TEXT);
    const edit = screen.getByRole('button', { name: 'Edit questions' }) as HTMLButtonElement;
    expect(edit.disabled).toBe(false);
    expect(edit.title).toBe('');
    fireEvent.click(edit);
    expect(await screen.findByRole('textbox', { name: 'Form title' })).toBeTruthy();
  });
});

describe('US-048 respondent count', () => {
  it('US-048-AC2: no badge on the first load; a rise of 3 between polls shows "+3" for 1.2 seconds', async () => {
    const { ev } = await openLive();
    expect(count()).toBe('38');
    expect(screen.queryByTestId('count-badge')).toBeNull();
    ev.count = 41;
    await advance(POLL);
    expect(count()).toBe('41');
    expect(screen.getByTestId('count-badge').textContent).toBe('+3');
    await advance(1000);
    expect(screen.getByTestId('count-badge').textContent).toBe('+3');
    await advance(300);
    expect(screen.queryByTestId('count-badge')).toBeNull();
  });

  it('US-048-AC2: a poll with the same count shows no badge; a later rise shows its own N', async () => {
    const { ev } = await openLive();
    await advance(POLL);
    expect(screen.queryByTestId('count-badge')).toBeNull();
    ev.count = 39;
    await advance(POLL);
    expect(screen.getByTestId('count-badge').textContent).toBe('+1');
    await advance(1400);
    ev.count = 44;
    await advance(POLL);
    expect(screen.getByTestId('count-badge').textContent).toBe('+5');
  });

  it('US-048-AC2: a count that goes down shows no badge', async () => {
    const { ev } = await openLive();
    ev.count = 30;
    await advance(POLL);
    expect(count()).toBe('30');
    expect(screen.queryByTestId('count-badge')).toBeNull();
  });

  it('US-048-AC3: the label reads "respondents so far", and "respondent so far" when the count is 1', async () => {
    const { ev } = await openLive(liveOpen({ count: 0, lastAt: null }));
    expect(screen.getByText('respondents so far')).toBeTruthy();
    ev.count = 1;
    ev.lastAt = TEST_NOW + MIN;
    await advance(POLL);
    expect(screen.getByText('respondent so far')).toBeTruthy();
    expect(screen.queryByText('respondents so far')).toBeNull();
    ev.count = 2;
    await advance(POLL);
    expect(screen.getByText('respondents so far')).toBeTruthy();
  });

  it('US-048-AC4: with reduced motion requested, the badge appears without the animation class', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('prefers-reduced-motion: reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
    const { ev } = await openLive();
    ev.count = 40;
    await advance(POLL);
    const badge = screen.getByTestId('count-badge');
    expect(badge.textContent).toBe('+2');
    expect(badge.getAttribute('data-motion')).toBe('reduced');
    expect(badge.className).not.toContain('badge-animate');
    await advance(1300);
    expect(screen.queryByTestId('count-badge')).toBeNull();
  });

  it('US-048-AC4: without that request the badge animates', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
    const { ev } = await openLive();
    ev.count = 40;
    await advance(POLL);
    const badge = screen.getByTestId('count-badge');
    expect(badge.getAttribute('data-motion')).toBe('full');
    expect(badge.className).toContain('badge-animate');
  });

  it('US-048-AC5: pressing Start on a stopped event shows 0 at once and no "+" badge for the new sitting', async () => {
    const { ev } = await openLive(liveStopped());
    await screen.findByText(STOPPED_TEXT);
    expect(count()).toBe('38');
    fireEvent.click(screen.getByRole('button', { name: 'Start session' }));
    await screen.findByRole('button', { name: 'Stop session' });
    expect(count()).toBe('0');
    expect(screen.queryByTestId('count-badge')).toBeNull();
    await advance(POLL);
    expect(count()).toBe('0');
    expect(screen.queryByTestId('count-badge')).toBeNull();
    expect(screen.queryByText(/Latest response at/)).toBeNull();
    expect(ev.calls.filter((c) => c.endsWith('/session/start'))).toHaveLength(1);
  });

  it('US-048-AC5: a new sitting started on another laptop shows 0 without a badge, and its first response shows +1', async () => {
    const { ev } = await openLive();
    expect(count()).toBe('38');
    ev.sitting = ev.nextSitting;
    ev.count = 0;
    ev.lastAt = null;
    await advance(POLL);
    expect(count()).toBe('0');
    expect(screen.queryByTestId('count-badge')).toBeNull();
    ev.count = 1;
    ev.lastAt = TEST_NOW + 61 * MIN;
    await advance(POLL);
    expect(screen.getByTestId('count-badge').textContent).toBe('+1');
  });
});

describe('US-048 respondent count: a bigger count in a different sitting is not a rise', () => {
  it('US-048-AC5: a poll that finds a new sitting already holding more responses than the old one shows no badge', async () => {
    const { ev } = await openLive(liveOpen({ count: 2 }));
    expect(count()).toBe('2');
    ev.sitting = ev.nextSitting;
    ev.count = 5;
    await advance(POLL);
    expect(count()).toBe('5');
    expect(screen.queryByTestId('count-badge')).toBeNull();
  });
});

describe('US-049 latest response time, answers hidden', () => {
  it('US-049-AC1: "Latest response at 7:48 pm" shows lastAt and follows it', async () => {
    const { ev } = await openLive();
    expect(screen.getByText('Latest response at 7:48 pm')).toBeTruthy();
    ev.count = 39;
    ev.lastAt = TEST_NOW + 22 * MIN;
    await advance(POLL);
    expect(screen.getByText('Latest response at 7:52 pm')).toBeTruthy();
  });

  it('US-049-AC1: the line is hidden while the count is 0', async () => {
    await openLive(liveOpen({ count: 0, lastAt: null }));
    expect(screen.queryByText(/Latest response at/)).toBeNull();
  });

  it('US-049-AC1: the line is hidden when the relay sends a time with a count of 0', async () => {
    await openLive(liveOpen({ count: 0, lastAt: TEST_NOW + MIN }));
    expect(screen.queryByText(/Latest response at/)).toBeNull();
  });

  it('US-049-AC3: the subtitle reads the date, the start time and where answers go', async () => {
    await openLive();
    expect(screen.getByText("Tue 1 Dec 2026. Started 7:30 pm. Answers go straight to this event's spreadsheet and are not shown here.")).toBeTruthy();
  });

  it('US-049-AC2: even if the feed carried answer text, the event screen never shows it (non-negotiable: answers are never shown)', async () => {
    await openLive(
      liveOpen({
        extra: { questions: [{ id: 'x', seq: 1, text: 'SECRET ANSWER ONE', receivedAt: TEST_NOW }], answers: { fq_1: 'SECRET ANSWER TWO' }, responses: ['SECRET ANSWER THREE'] },
      }),
    );
    await advance(POLL);
    expect(document.body.textContent).not.toContain('SECRET ANSWER');
    expect(screen.queryByTestId('bubble')).toBeNull();
  });
});

describe('event live: carried items', () => {
  it('US-077-AC2: with the server unreachable, Start and Stop on the event live screen are disabled with "Needs a connection to the server."', async () => {
    const { ev } = await openLive();
    ev.offline = true;
    await advance(POLL * 2);
    await screen.findByText(/Can't reach the server\./);
    const stop = screen.getByRole('button', { name: 'Stop session' }) as HTMLButtonElement;
    expect(stop.disabled).toBe(true);
    expect(stop.title).toBe('Needs a connection to the server.');
    // The last data stays.
    expect(count()).toBe('38');
    ev.offline = false;
    await advance(15_000);
    expect((screen.getByRole('button', { name: 'Stop session' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('US-077-AC2: a stopped event\'s Start is disabled the same way', async () => {
    const { ev } = await openLive(liveStopped());
    await screen.findByText(STOPPED_TEXT);
    ev.offline = true;
    await advance(POLL * 2);
    await screen.findByText(/Can't reach the server\./);
    const start = screen.getByRole('button', { name: 'Start session' }) as HTMLButtonElement;
    expect(start.disabled).toBe(true);
    expect(start.title).toBe('Needs a connection to the server.');
  });

  it('US-078-AC1: the event live feed reporting "degraded" shows the amber banner with the waiting count', async () => {
    const { ev } = await openLive();
    expect(screen.queryByText(/Google Sheets isn't accepting answers/)).toBeNull();
    ev.google = { state: 'degraded', lastError: 'boom', lastSuccessAt: null };
    ev.pendingWrites = 3;
    await advance(POLL);
    expect(screen.getByText("Google Sheets isn't accepting answers right now. 3 answers are saved on the server and will be written automatically.")).toBeTruthy();
    ev.pendingWrites = 1;
    await advance(POLL);
    expect(screen.getByText("Google Sheets isn't accepting answers right now. 1 answer is saved on the server and will be written automatically.")).toBeTruthy();
  });

  it('US-078-AC2: "needs_reconnect" on the event live feed shows the reconnect banner; "ok" with nothing waiting removes it', async () => {
    const { ev } = await openLive();
    ev.google = { state: 'needs_reconnect', lastError: 'revoked', lastSuccessAt: null };
    ev.pendingWrites = 5;
    await advance(POLL);
    expect(screen.getByText('Google access has stopped working. 5 answers are saved on the server. Ask the app owner to reconnect Google (setup guide, part F).')).toBeTruthy();
    ev.google = { state: 'ok', lastError: null, lastSuccessAt: null };
    ev.pendingWrites = 0;
    await advance(POLL);
    expect(screen.queryByText(/Google access has stopped working/)).toBeNull();
  });

  it('US-037-AC3: while a QR window is fullscreen the event live screen shows "QR fullscreen on <display> · Exit"', async () => {
    await openLive();
    expect(screen.queryByText(/QR fullscreen on/)).toBeNull();
    await act(async () => {
      await emit('qr-fullscreen-changed', { label: `qr-${OPEN_EVENT.id}`, active: true, monitorName: 'LG TV', strategy: 'a' });
    });
    expect(document.querySelector('.qr-chip')!.textContent).toBe('QR fullscreen on LG TV · Exit');
    expect(within(document.querySelector('.qr-chip') as HTMLElement).getByRole('button', { name: 'Exit' })).toBeTruthy();
  });

  it('US-039-AC1: the event live screen of an open session is the screen the keep-awake store holds; stopped or left, it is not', async () => {
    const { ev } = await openLive();
    expect(openSessions.get().screen).toEqual({ itemId: OPEN_EVENT.id, open: true });
    ev.open = false;
    ev.sitting = { ...sittingOne, stoppedAt: TEST_NOW + 40 * MIN, stopReason: 'host' };
    await advance(POLL);
    expect(openSessions.get().screen).toEqual({ itemId: OPEN_EVENT.id, open: false });
    fireEvent.click(screen.getByRole('link', { name: 'All classes and events' }));
    await screen.findByRole('heading', { name: /Your classes and/ });
    expect(openSessions.get().screen).toBeNull();
  });
});
