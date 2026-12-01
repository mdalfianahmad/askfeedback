// The QR window loads `/qr?kind=…&name=…&url=…` (built by Rust in display/spec.rs).
import type { QrScreenProps } from './QrScreen.tsx';

export const QR_PATH = '/qr';

/** The QR view's props from the window URL's query string, or null if they are not valid. */
export function qrPropsFromSearch(search: string): QrScreenProps | null {
  const q = new URLSearchParams(search);
  const kind = q.get('kind');
  const name = q.get('name')?.trim() ?? '';
  const url = q.get('url') ?? '';
  if ((kind !== 'class' && kind !== 'event') || !name || !/^https?:\/\/[^\s]+$/.test(url)) return null;
  return { kind, name, url };
}
