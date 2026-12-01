// QR window commands the host screens use besides `qr_open` (see native/display.ts).
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

export const QR_CLOSED = 'qr-closed';
export const QR_UPDATE = 'qr-update';

/** US-033-AC5, US-034-AC3: new name and address for an open QR window (title and view follow). */
export function qrUpdate(itemId: string, name: string, url: string): Promise<void> {
  return invoke<void>('qr_update', { itemId, name, url });
}

/** US-033-AC4: close one item's QR window (item deleted). */
export function qrClose(itemId: string): Promise<void> {
  return invoke<void>('qr_close', { itemId });
}

/** A QR window went away (host closed it, item deleted, disconnect). The payload is its label. */
export function onQrClosed(cb: (label: string) => void): Promise<() => void> {
  return listen<string>(QR_CLOSED, (e) => cb(e.payload));
}

export function onQrUpdate(cb: (p: { label?: string; name: string; url: string }) => void): Promise<() => void> {
  return listen<{ label?: string; name: string; url: string }>(QR_UPDATE, (e) => cb(e.payload));
}
