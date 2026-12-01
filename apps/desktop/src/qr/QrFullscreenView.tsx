import type { ItemKind } from '@askfeedback/shared';

export interface QrFullscreenViewProps {
  kind: ItemKind;
  name: string;
  url: string;
  onExit: () => void;
}

export function QrFullscreenView(_props: QrFullscreenViewProps) {
  return null;
}
