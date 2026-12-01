import type { ItemKind } from '@askfeedback/shared';
import type { StrategyCode } from '../native/display.ts';

export interface QrWindowViewProps {
  kind: ItemKind;
  name: string;
  url: string;
  onFullscreen: () => void;
  /** Strategies tried when fullscreen failed (US-035-AC5); null when it has not failed. */
  failedTried?: StrategyCode[] | null;
}

export function QrWindowView(_props: QrWindowViewProps) {
  return null;
}
