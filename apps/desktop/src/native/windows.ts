// Window commands that are not display commands.

/** US-009-AC1: close every QR window (labels `qr-*`). */
export function closeQrWindows(): Promise<void> {
  return Promise.reject(new Error('not wired'));
}
