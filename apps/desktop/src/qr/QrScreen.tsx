import type { ItemKind } from '@askfeedback/shared';

export interface QrScreenProps {
  kind: ItemKind;
  name: string;
  url: string;
}

/** The QR window's content: window view (B3/B7) or fullscreen view (B4/B8). */
export function QrScreen(_props: QrScreenProps) {
  return null;
}
