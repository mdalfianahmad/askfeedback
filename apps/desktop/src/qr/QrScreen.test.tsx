import { emit } from '@tauri-apps/api/event';
import { clearMocks, mockIPC, mockWindows } from '@tauri-apps/api/mocks';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FullscreenResult } from '../native/display.ts';
import { QrScreen } from './QrScreen.tsx';
import { classQr, eventQr } from './qr-fixtures.ts';

const LABEL = `qr-${classQr.itemId}`;
let calls: Array<[string, unknown]>;
let fullscreenResult: FullscreenResult;

beforeEach(() => {
  calls = [];
  fullscreenResult = { ok: true, monitorName: 'Projector', strategy: 'a', tried: ['a'] };
  mockWindows(LABEL);
  mockIPC(
    (cmd, args) => {
      calls.push([cmd, args]);
      if (cmd === 'qr_fullscreen') return fullscreenResult;
      return null;
    },
    { shouldMockEvents: true },
  );
});

afterEach(() => {
  cleanup();
  clearMocks();
});

const commands = () => calls.map(([c]) => c).filter((c) => !c.startsWith('plugin:'));

async function goFullscreen() {
  fireEvent.click(screen.getByRole('button', { name: 'Fullscreen' }));
  return screen.findByRole('button', { name: 'Exit fullscreen (Esc)' });
}

describe('QR window content: windowed and fullscreen', () => {
  it('US-035-AC4: the fullscreen view copies B4: eyebrow, headline, name, hint, exit button', async () => {
    render(<QrScreen kind="class" name={classQr.name} url={classQr.url} />);
    await goFullscreen();
    expect(calls).toContainEqual(['qr_fullscreen', { label: LABEL }]);
    expect(screen.getByText('Class Q&A')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Scan to ask your questions' })).toBeTruthy();
    expect(screen.getByText('Contracts 101, Tuesday evening')).toBeTruthy();
    expect(screen.getByText('Point your phone camera at the code.')).toBeTruthy();
    expect(document.querySelector('.qr-fs .qr-tile svg')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Fullscreen' })).toBeNull();
  });

  it('US-035-AC4: the fullscreen view copies B8 for an event', async () => {
    render(<QrScreen kind="event" name={eventQr.name} url={eventQr.url} />);
    await goFullscreen();
    expect(screen.getByText('Event feedback')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Scan to share your feedback' })).toBeTruthy();
    expect(screen.getByText('Annual Community Dinner')).toBeTruthy();
  });

  it('US-035-AC5: when every strategy fails, the window stays windowed and shows the message with the strategies tried', async () => {
    fullscreenResult = { ok: false, monitorName: 'Projector', strategy: null, tried: ['a', 'b', 'c'] };
    render(<QrScreen kind="class" name={classQr.name} url={classQr.url} />);
    fireEvent.click(screen.getByRole('button', { name: 'Fullscreen' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain("Couldn't go fullscreen on this display. Drag this window to the display and maximise it.");
    expect(alert.textContent).toContain('a (fullscreen on display), b (simple fullscreen), c (borderless cover)');
    expect(screen.queryByRole('button', { name: 'Exit fullscreen (Esc)' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Fullscreen' })).toBeTruthy();
  });

  it('US-035-AC5: a command error is shown the same way, not swallowed', async () => {
    mockIPC((cmd) => {
      if (cmd === 'qr_fullscreen') throw new Error('no display found');
      return null;
    });
    render(<QrScreen kind="class" name={classQr.name} url={classQr.url} />);
    fireEvent.click(screen.getByRole('button', { name: 'Fullscreen' }));
    expect((await screen.findByRole('alert')).textContent).toContain("Couldn't go fullscreen on this display.");
  });

  it('US-037-AC1: Esc in the fullscreen QR window exits', async () => {
    render(<QrScreen kind="class" name={classQr.name} url={classQr.url} />);
    await goFullscreen();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(await screen.findByRole('button', { name: 'Fullscreen' })).toBeTruthy();
    expect(calls).toContainEqual(['qr_exit_fullscreen', { label: LABEL }]);
  });

  it('US-037-AC1: Esc while windowed does nothing', async () => {
    render(<QrScreen kind="class" name={classQr.name} url={classQr.url} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    await act(async () => {});
    expect(commands()).toEqual([]);
  });

  it('US-037-AC2: the "Exit fullscreen (Esc)" button exits', async () => {
    render(<QrScreen kind="class" name={classQr.name} url={classQr.url} />);
    const exit = await goFullscreen();
    fireEvent.click(exit);
    expect(await screen.findByRole('button', { name: 'Fullscreen' })).toBeTruthy();
    expect(commands()).toEqual(['qr_fullscreen', 'qr_exit_fullscreen']);
  });

  it('US-037-AC3: an exit started elsewhere (main window chip, watcher) returns this window to the window view', async () => {
    render(<QrScreen kind="class" name={classQr.name} url={classQr.url} />);
    await goFullscreen();
    await act(async () => {
      await emit('qr-fullscreen-changed', { label: 'qr-other', active: false, monitorName: null, strategy: null });
    });
    expect(screen.getByRole('button', { name: 'Exit fullscreen (Esc)' })).toBeTruthy();
    await act(async () => {
      await emit('qr-fullscreen-changed', { label: LABEL, active: false, monitorName: null, strategy: null });
    });
    expect(await screen.findByRole('button', { name: 'Fullscreen' })).toBeTruthy();
  });

  it('US-036-AC2: with one monitor, Fullscreen fills that screen and Esc and the exit button both work', async () => {
    fullscreenResult = { ok: true, monitorName: 'Built-in Retina Display', strategy: 'a', tried: ['a'] };
    render(<QrScreen kind="class" name={classQr.name} url={classQr.url} />);
    await goFullscreen();
    fireEvent.keyDown(window, { key: 'Escape' });
    await screen.findByRole('button', { name: 'Fullscreen' });
    const exit = await goFullscreen();
    fireEvent.click(exit);
    await screen.findByRole('button', { name: 'Fullscreen' });
    expect(commands()).toEqual(['qr_fullscreen', 'qr_exit_fullscreen', 'qr_fullscreen', 'qr_exit_fullscreen']);
  });
});

describe('S1 review: Fullscreen double click', () => {
  it('US-035-AC1: the Fullscreen button is disabled while the request runs, so a second click sends nothing', async () => {
    let release!: (r: FullscreenResult) => void;
    mockIPC(
      (cmd, args) => {
        calls.push([cmd, args]);
        if (cmd === 'qr_fullscreen') return new Promise<FullscreenResult>((res) => (release = res));
        return null;
      },
      { shouldMockEvents: true },
    );
    render(<QrScreen kind="class" name={classQr.name} url={classQr.url} />);
    const btn = screen.getByRole('button', { name: /Fullscreen/ }) as HTMLButtonElement;
    fireEvent.click(btn);
    await act(async () => {});
    expect(btn.disabled).toBe(true);
    fireEvent.click(btn);
    fireEvent.click(btn);
    expect(calls.filter(([c]) => c === 'qr_fullscreen')).toHaveLength(1);
    await act(async () => release({ ok: false, monitorName: 'Projector', strategy: null, tried: ['a'] }));
    // Failed: the button is back, so the host can try again.
    expect((screen.getByRole('button', { name: 'Fullscreen' }) as HTMLButtonElement).disabled).toBe(false);
  });
});

describe('QR window follows the host screen', () => {
  it('US-033-AC5: a qr-update event changes the name and the window shows it', async () => {
    render(<QrScreen kind="class" name={classQr.name} url={classQr.url} />);
    expect(screen.getByText(classQr.name)).toBeTruthy();
    await act(async () => {
      await emit('qr-update', { name: 'Contracts 102', url: classQr.url });
    });
    expect(await screen.findByText('Contracts 102')).toBeTruthy();
    expect(screen.queryByText(classQr.name)).toBeNull();
  });

  it('US-034-AC3: a qr-update with a different base address redraws the code and the printed address with the same path', async () => {
    const { svgToMatrix, decode } = await import('./qr-test-helpers.ts');
    render(<QrScreen kind="class" name={classQr.name} url={classQr.url} />);
    await act(async () => {
      await emit('qr-update', { name: classQr.name, url: 'https://ask.example.org/c/MN4K7Q' });
    });
    expect(await screen.findByText('ask.example.org/c/MN4K7Q')).toBeTruthy();
    const svg = document.querySelector('.qr-tile svg') as SVGSVGElement;
    expect(decode(svgToMatrix(svg))).toBe('https://ask.example.org/c/MN4K7Q');
  });

  it('US-034-AC3: an update with an address that is not http(s) is ignored', async () => {
    render(<QrScreen kind="class" name={classQr.name} url={classQr.url} />);
    await act(async () => {
      await emit('qr-update', { name: 'x', url: 'javascript:alert(1)' });
    });
    expect(screen.getByText('localhost:8787/c/MN4K7Q')).toBeTruthy();
  });
});
