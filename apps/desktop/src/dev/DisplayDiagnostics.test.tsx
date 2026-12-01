import { clearMocks, mockIPC, mockWindows } from '@tauri-apps/api/mocks';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import DisplayDiagnostics from './DisplayDiagnostics.tsx';

let calls: Array<[string, unknown]>;
const log = Array.from({ length: 25 }, (_, i) => `fullscreen strategy=a result=ok monitor=Projector size=1920x1080 scale=1 #${i}`);

beforeEach(() => {
  calls = [];
  mockWindows('main');
  mockIPC(
    (cmd, args) => {
      calls.push([cmd, args]);
      if (cmd === 'display_monitors')
        return [
          { name: 'Built-in Retina Display', x: 0, y: 0, width: 2880, height: 1800, scale: 2 },
          { name: 'Projector', x: 2880, y: 0, width: 1920, height: 1080, scale: 1 },
        ];
      if (cmd === 'display_log') return log;
      if (cmd === 'qr_open') return 'qr-x';
      return null;
    },
    { shouldMockEvents: true },
  );
});

afterEach(() => {
  cleanup();
  clearMocks();
});

describe('US-093-AC6 display diagnostics screen (/dev/display)', () => {
  it('US-093-AC6: lists each monitor with name, position, size and scale', async () => {
    render(<DisplayDiagnostics />);
    expect(screen.getByRole('heading', { level: 1, name: 'Display diagnostics' })).toBeTruthy();
    await screen.findByText('Projector');
    const rows = screen.getAllByRole('row');
    const text = rows.map((r) => r.textContent);
    expect(text).toContain('Built-in Retina Display0, 02880 × 18002');
    expect(text).toContain('Projector2880, 01920 × 10801');
  });

  it('US-093-AC6: opens a QR window for the class and event fixtures at the local relay URLs', async () => {
    render(<DisplayDiagnostics />);
    fireEvent.click(screen.getByRole('button', { name: 'Open class QR' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open event QR' }));
    await act(async () => {});
    const opens = calls.filter(([c]) => c === 'qr_open').map(([, a]) => a);
    expect(opens).toEqual([
      { itemId: 'it_aaaaaaaaaaaaaaaaaaa1', kind: 'class', name: 'Contracts 101, Tuesday evening', url: 'http://localhost:8787/c/MN4K7Q' },
      expect.objectContaining({ kind: 'event', name: 'Annual Community Dinner', url: 'http://localhost:8787/f/RT8W3H' }),
    ]);
  });

  it('US-093-AC6: shows the last 20 fullscreen strategy log lines on screen', async () => {
    render(<DisplayDiagnostics />);
    const items = await screen.findAllByText(/^fullscreen strategy=/);
    expect(items).toHaveLength(20);
    expect(items[0]?.textContent).toMatch(/#5$/);
    expect(items[19]?.textContent).toMatch(/#24$/);
  });
});
