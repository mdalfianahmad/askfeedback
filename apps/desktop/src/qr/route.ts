// The QR window loads `/qr?kind=…&name=…&url=…` (built by Rust in display/spec.rs).
import type { QrScreenProps } from './QrScreen.tsx';

export const QR_PATH = '/qr';

/** The QR view's props from the window URL's query string, or null if they are not valid. */
export function qrPropsFromSearch(_search: string): QrScreenProps | null {
  return null;
}
