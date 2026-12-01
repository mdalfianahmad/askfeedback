import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CLASS, classRelay, liveState, type LiveState } from '../class/class-test-utils.ts';
import { relayState, toApi } from '../home/home-test-utils.ts';
import { FIXTURE_KEY, renderApp, setupHarness, teardownHarness } from '../test/harness.tsx';
import { openSpreadsheet } from './spreadsheet.ts';

afterEach(() => {
  teardownHarness();
  vi.restoreAllMocks();
});

const SHEET = 'https://docs.google.com/spreadsheets/d/secret-sheet-id';

async function openClass(over: Record<string, unknown> = {}, live: LiveState = liveState()) {
  const base = relayState({ items: relayState().items.map((i) => (i.id === CLASS.id ? toApi(CLASS, over) : i)) });
  const h = setupHarness({ stored: FIXTURE_KEY, fetch: classRelay(live, base) });
  renderApp();
  const card = (await screen.findByText(CLASS.name)).closest('[data-testid="item-card"]') as HTMLElement;
  fireEvent.click(within(card).getByText('Open class'));
  await screen.findByRole('button', { name: /Show QR code/ });
  return h;
}
const sheetBtn = () => screen.getByRole('button', { name: /^(Open spreadsheet|Spreadsheet being created…)$/ }) as HTMLButtonElement;

describe('Open spreadsheet', () => {
  it('US-031-AC1: Open spreadsheet opens the item\'s spreadsheetUrl through the opener plugin', async () => {
    const h = await openClass();
    await vi.waitFor(() => expect(sheetBtn().disabled).toBe(false));
    fireEvent.click(sheetBtn());
    await vi.waitFor(() => expect(h.ipc('plugin:opener|open_url')).toHaveLength(1));
    expect((h.ipc('plugin:opener|open_url')[0] as { args: unknown }).args).toEqual({ url: SHEET });
  });

  it('US-031-AC2: with no URL yet it is disabled and reads "Spreadsheet being created…"', async () => {
    const h = await openClass({ spreadsheetUrl: null, spreadsheetState: 'pending' });
    const b = await screen.findByRole('button', { name: 'Spreadsheet being created…' });
    expect((b as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(b);
    expect(h.ipc('plugin:opener|open_url')).toHaveLength(0);
  });

  it('US-031-AC2: when Google needs reconnecting it is disabled with the reason in a tooltip', async () => {
    const live = liveState({ google: { state: 'needs_reconnect', lastError: 'x', lastSuccessAt: null } });
    const h = await openClass({}, live);
    await vi.waitFor(() => expect(sheetBtn().disabled).toBe(true));
    expect(sheetBtn().title).toBe('Google access has stopped working. Ask the app owner to reconnect Google.');
    fireEvent.click(sheetBtn());
    expect(h.ipc('plugin:opener|open_url')).toHaveLength(0);
  });

  it('US-031-AC2: when the spreadsheet is missing it is disabled with the reason in a tooltip', async () => {
    const h = await openClass({ spreadsheetState: 'missing' });
    await vi.waitFor(() => expect(sheetBtn().disabled).toBe(true));
    expect(sheetBtn().title).toBe("This spreadsheet can't be found in Google Drive.");
    fireEvent.click(sheetBtn());
    expect(h.ipc('plugin:opener|open_url')).toHaveLength(0);
  });

  it('US-031-AC3: only https://docs.google.com/spreadsheets/ URLs are opened; anything else is refused and logged', async () => {
    const h = setupHarness({ stored: FIXTURE_KEY });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await openSpreadsheet(`${SHEET}/edit#gid=0`)).toBe('opened');
    expect(h.ipc('plugin:opener|open_url')).toHaveLength(1);
    const refused = [
      'http://docs.google.com/spreadsheets/d/x',
      'https://docs.google.com/document/d/x',
      'https://docs.google.com.evil.example/spreadsheets/d/x',
      'https://evil.example/https://docs.google.com/spreadsheets/d/x',
      'https://docs.google.com/spreadsheets',
      'javascript:alert(1)',
      'file:///etc/passwd',
      '',
      ' https://docs.google.com/spreadsheets/d/x',
    ];
    for (const url of refused) expect(await openSpreadsheet(url), url).toBe('refused');
    expect(h.ipc('plugin:opener|open_url')).toHaveLength(1);
    expect(warn).toHaveBeenCalledTimes(refused.length);
  });

  it('US-031-AC3: a refused URL on the button opens nothing and does not crash the screen', async () => {
    const h = await openClass({ spreadsheetUrl: 'https://evil.example/spreadsheets/d/x' });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await vi.waitFor(() => expect(sheetBtn().disabled).toBe(false));
    fireEvent.click(sheetBtn());
    await vi.waitFor(() => expect(warn).toHaveBeenCalled());
    expect(h.ipc('plugin:opener|open_url')).toHaveLength(0);
  });
});
