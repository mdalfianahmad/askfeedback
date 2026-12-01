import { clearMocks, mockIPC } from '@tauri-apps/api/mocks';
import { afterEach, describe, expect, it } from 'vitest';
import { qrExitFullscreen, qrFullscreen, qrOpen } from './display.ts';

afterEach(clearMocks);

describe('display.ts wraps the display commands', () => {
  it('US-033-AC1: qrOpen sends qr_open with {itemId, kind, name, url} and returns the window label', async () => {
    const calls: Array<[string, unknown]> = [];
    mockIPC((cmd, args) => {
      calls.push([cmd, args]);
      return 'qr-it_aaaaaaaaaaaaaaaaaaa1';
    });
    const label = await qrOpen({
      itemId: 'it_aaaaaaaaaaaaaaaaaaa1',
      kind: 'class',
      name: 'Contracts 101, Tuesday evening',
      url: 'http://localhost:8787/c/MN4K7Q',
    });
    expect(label).toBe('qr-it_aaaaaaaaaaaaaaaaaaa1');
    expect(calls).toEqual([
      [
        'qr_open',
        {
          itemId: 'it_aaaaaaaaaaaaaaaaaaa1',
          kind: 'class',
          name: 'Contracts 101, Tuesday evening',
          url: 'http://localhost:8787/c/MN4K7Q',
        },
      ],
    ]);
  });

  it('US-037-AC3: qrFullscreen and qrExitFullscreen send the window label only', async () => {
    const calls: Array<[string, unknown]> = [];
    mockIPC((cmd, args) => {
      calls.push([cmd, args]);
      return cmd === 'qr_fullscreen' ? { ok: true, monitorName: 'Projector', strategy: 'a', tried: ['a'] } : null;
    });
    await expect(qrFullscreen('qr-x')).resolves.toEqual({ ok: true, monitorName: 'Projector', strategy: 'a', tried: ['a'] });
    await qrExitFullscreen('qr-x');
    expect(calls).toEqual([
      ['qr_fullscreen', { label: 'qr-x' }],
      ['qr_exit_fullscreen', { label: 'qr-x' }],
    ]);
  });
});
