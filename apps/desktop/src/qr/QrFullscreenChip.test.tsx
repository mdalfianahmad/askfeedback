import { emit } from '@tauri-apps/api/event';
import { clearMocks, mockIPC, mockWindows } from '@tauri-apps/api/mocks';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { QrFullscreenChip } from './QrFullscreenChip.tsx';

let calls: Array<[string, unknown]>;

beforeEach(() => {
  calls = [];
  mockWindows('main');
  mockIPC(
    (cmd, args) => {
      calls.push([cmd, args]);
      return null;
    },
    { shouldMockEvents: true },
  );
});

afterEach(() => {
  cleanup();
  clearMocks();
});

const changed = (label: string, active: boolean, monitorName: string | null) =>
  act(async () => {
    await emit('qr-fullscreen-changed', { label, active, monitorName, strategy: active ? 'a' : null });
  });

describe('US-037 main window exit chip', () => {
  it('US-037-AC3: while fullscreen the main window shows "QR fullscreen on <display name> · Exit"', async () => {
    const { container } = render(<QrFullscreenChip />);
    expect(container.textContent).toBe('');
    await changed('qr-it_aaaaaaaaaaaaaaaaaaa1', true, 'LG TV');
    expect(container.textContent).toBe('QR fullscreen on LG TV · Exit');
    await changed('qr-it_aaaaaaaaaaaaaaaaaaa1', false, null);
    expect(container.textContent).toBe('');
  });

  it('US-037-AC3: Exit works without focusing the QR window', async () => {
    render(<QrFullscreenChip />);
    await changed('qr-it_aaaaaaaaaaaaaaaaaaa1', true, 'Projector');
    fireEvent.click(screen.getByRole('button', { name: 'Exit' }));
    await act(async () => {});
    const sent = calls.filter(([c]) => !c.startsWith('plugin:event|'));
    expect(sent).toEqual([['qr_exit_fullscreen', { label: 'qr-it_aaaaaaaaaaaaaaaaaaa1' }]]);
    expect(calls.some(([c]) => /focus/i.test(c))).toBe(false);
  });

  it('US-037-AC3: each fullscreen QR window gets its own chip', async () => {
    render(<QrFullscreenChip />);
    await changed('qr-a', true, 'Projector');
    await changed('qr-b', true, 'LG TV');
    expect(screen.getAllByRole('button', { name: 'Exit' })).toHaveLength(2);
    await changed('qr-a', false, null);
    expect(screen.getByText(/QR fullscreen on LG TV/)).toBeTruthy();
    expect(screen.queryByText(/Projector/)).toBeNull();
  });
});
