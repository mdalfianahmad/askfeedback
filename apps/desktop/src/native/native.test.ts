import { clearMocks, mockIPC } from '@tauri-apps/api/mocks';
import { afterEach, describe, expect, it } from 'vitest';
import { copyText } from './clipboard.ts';
import { keyDelete, keyGet, keyPendingDelete, keyPendingGet, keyPendingSet, keySet } from './credentials.ts';
import { closeQrWindows } from './windows.ts';

afterEach(clearMocks);

describe('src/native wrappers send the Rust command names', () => {
  it('US-004-AC1: key_get, key_set, key_delete and the pending trio', async () => {
    const calls: Array<[string, unknown]> = [];
    mockIPC((cmd, args) => {
      calls.push([cmd, args]);
      return cmd.endsWith('_get') ? 'K7QM4TX9WR2D8HNB' : null;
    });
    await expect(keyGet()).resolves.toBe('K7QM4TX9WR2D8HNB');
    await keySet('K7QM4TX9WR2D8HNB');
    await keyDelete();
    await expect(keyPendingGet()).resolves.toBe('K7QM4TX9WR2D8HNB');
    await keyPendingSet('2D8HNBK7QM4TX9WR');
    await keyPendingDelete();
    expect(calls.map(([c]) => c)).toEqual(['key_get', 'key_set', 'key_delete', 'key_pending_get', 'key_pending_set', 'key_pending_delete']);
    expect(calls[1]![1]).toEqual({ key: 'K7QM4TX9WR2D8HNB' });
    expect(calls[4]![1]).toEqual({ key: '2D8HNBK7QM4TX9WR' });
  });

  it('US-001-AC4: copyText writes through the clipboard plugin', async () => {
    const calls: Array<[string, unknown]> = [];
    mockIPC((cmd, args) => void calls.push([cmd, args]));
    await copyText('K7QM-4TX9-WR2D-8HNB');
    expect(calls).toEqual([['plugin:clipboard-manager|write_text', { text: 'K7QM-4TX9-WR2D-8HNB' }]]);
  });

  it('US-009-AC1: closeQrWindows sends qr_close_all', async () => {
    const calls: string[] = [];
    mockIPC((cmd) => void calls.push(cmd));
    await closeQrWindows();
    expect(calls).toEqual(['qr_close_all']);
  });
});
