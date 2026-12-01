// Window commands that are not display commands.
import { invoke } from '@tauri-apps/api/core';

/** US-009-AC1: close every QR window (labels `qr-*`). */
export function closeQrWindows(): Promise<void> {
  return invoke<void>('qr_close_all');
}
