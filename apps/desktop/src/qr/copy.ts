// QR window and fullscreen copy, from boards B3, B4, B7 and B8.
import type { ItemKind } from '@askfeedback/shared';
import type { StrategyCode } from '../native/display.ts';

export const headline = (kind: ItemKind) => (kind === 'class' ? 'Scan to ask your questions' : 'Scan to share your feedback');
export const eyebrow = (kind: ItemKind) => (kind === 'class' ? 'Class Q&A' : 'Event feedback');
export const WINDOW_HINT = 'Shows on your extended display. If none is found, it fills this screen.';
export const FULLSCREEN_HINT = 'Point your phone camera at the code.';
export const EXIT_LABEL = 'Exit fullscreen (Esc)';
export const FAILED =
  "Couldn't go fullscreen on this display. Drag this window to the display and maximise it.";

const strategyNames: Record<StrategyCode, string> = {
  a: 'fullscreen on display',
  b: 'simple fullscreen',
  c: 'borderless cover',
};

export const triedText = (tried: StrategyCode[]) =>
  `Tried: ${tried.map((s) => `${s} (${strategyNames[s]})`).join(', ')}.`;

/** The URL as printed under the code: without its scheme. */
export const displayUrl = (url: string) => url.replace(/^https?:\/\//, '');

export const qrLabel = (name: string) => `QR code for ${name}`;
